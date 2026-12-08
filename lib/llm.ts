import * as z from "zod";

// One place that talks to the model, through NVIDIA NIM's OpenAI-compatible
// Chat Completions API. Works with the hosted catalog (build.nvidia.com,
// https://integrate.api.nvidia.com/v1) or a self-hosted NIM container
// (set NIM_BASE_URL, e.g. http://localhost:8000/v1).
//
// Every feature asks for a JSON object that matches a Zod schema:
//  1. the schema goes in the prompt and, where the model supports it, in
//     NIM's `guided_json` field so decoding is constrained to it;
//  2. the reply is cleaned (reasoning tags, code fences) and validated;
//  3. if validation fails, the model gets one retry with the error.

export const BASE_URL = (process.env.NIM_BASE_URL || "https://integrate.api.nvidia.com/v1").replace(/\/$/, "");
export const MODEL = process.env.NIM_MODEL || "";

export function hasAI(): boolean {
  return Boolean(process.env.NVIDIA_API_KEY && MODEL);
}

// Remembers models that rejected guided_json so we stop sending it.
const noGuided = new Set<string>();

type Msg = { role: "system" | "user" | "assistant"; content: string };

export class AIError extends Error {}

async function complete(messages: Msg[], schema: object | null, maxTokens: number): Promise<string> {
  const useGuided = schema && process.env.NIM_GUIDED_JSON !== "false" && !noGuided.has(MODEL);
  const body: Record<string, unknown> = {
    model: MODEL,
    messages,
    temperature: Number(process.env.NIM_TEMPERATURE ?? 0.2),
    top_p: 0.9,
    max_tokens: maxTokens,
    stream: false,
  };
  if (useGuided) body.guided_json = schema;

  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(Number(process.env.NIM_TIMEOUT_MS ?? 120_000)),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    // Some hosted models don't accept guided_json: retry once without it.
    if (useGuided && (res.status === 400 || res.status === 422) && /guided|json|schema|extra|unsupported|unrecognized/i.test(text)) {
      noGuided.add(MODEL);
      return complete(messages, null, maxTokens);
    }
    if (res.status === 401 || res.status === 403) throw new AIError("NVIDIA rejected the API key (check NVIDIA_API_KEY).");
    if (res.status === 404) throw new AIError(`NIM model "${MODEL}" was not found at ${BASE_URL} (check NIM_MODEL).`);
    if (res.status === 429) throw new AIError("NVIDIA NIM is rate limiting requests. Wait a minute and try again.");
    throw new AIError(`NIM returned ${res.status}: ${text.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null; reasoning_content?: string | null }; finish_reason?: string }[];
  };
  const choice = data.choices?.[0];
  const content = choice?.message?.content ?? "";
  if (!content.trim()) {
    if (choice?.finish_reason === "length") throw new AIError("The model ran out of tokens before answering (raise NIM_MAX_TOKENS).");
    throw new AIError("The model returned an empty answer.");
  }
  return content;
}

/** Pull the JSON object out of a reply that may include reasoning or fences. */
export function extractJSON(text: string): unknown {
  let t = text.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/^[\s\S]*<\/think>/i, "").trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const start = t.indexOf("{");
  if (start === -1) throw new Error("no JSON object found");
  // Find the matching closing brace, respecting strings.
  let depth = 0,
    inStr = false,
    esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return JSON.parse(t.slice(start, i + 1));
  }
  throw new Error("JSON object was not closed (answer cut off?)");
}

export async function askJSON<S extends z.ZodType>(opts: {
  system: string;
  user: string;
  schema: S;
  maxTokens?: number;
  history?: { role: "user" | "assistant"; content: string }[];
}): Promise<z.infer<S>> {
  if (!hasAI()) throw new AIError("Set NVIDIA_API_KEY and NIM_MODEL to use the AI.");
  const jsonSchema = z.toJSONSchema(opts.schema, { target: "draft-7" });
  const maxTokens = opts.maxTokens ?? Number(process.env.NIM_MAX_TOKENS ?? 4096);

  const system = `${opts.system}

Respond with ONLY one JSON object that matches this JSON Schema. No prose, no markdown, no code fences.
${JSON.stringify(jsonSchema)}`;

  const messages: Msg[] = [
    { role: "system", content: system },
    ...(opts.history ?? []).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: opts.user },
  ];

  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await complete(messages, jsonSchema, maxTokens);
    try {
      const parsed = opts.schema.safeParse(extractJSON(raw));
      if (parsed.success) return parsed.data;
      lastError = z.prettifyError(parsed.error);
    } catch (e) {
      lastError = (e as Error).message;
    }
    messages.push(
      { role: "assistant", content: raw.slice(0, 4000) },
      { role: "user", content: `That answer was not valid for the schema (${lastError}). Reply again with only the corrected JSON object.` },
    );
  }
  throw new AIError(`The model's answer didn't match the expected format: ${lastError}`);
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === "TimeoutError") return "The model took too long to answer. Try again, or use a faster NIM model.";
    return err.message;
  }
  return String(err);
}
