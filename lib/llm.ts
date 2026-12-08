import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type * as z from "zod/v4";

// One place that talks to Claude. Every feature asks for a JSON object that
// matches a Zod schema (structured outputs), so the UI never parses prose.

export const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

export function hasClaude(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) client = new Anthropic();
  return client;
}

type Effort = "low" | "medium" | "high";

export async function askJSON<S extends z.ZodType>(opts: {
  system: string;
  user: string;
  schema: S;
  effort?: Effort;
  maxTokens?: number;
  history?: { role: "user" | "assistant"; content: string }[];
}): Promise<z.infer<S>> {
  const messages = [
    ...(opts.history ?? []).map((m) => ({ role: m.role, content: m.content })),
    { role: "user" as const, content: opts.user },
  ];

  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 16000,
    system: opts.system,
    messages,
    output_config: {
      effort: opts.effort ?? "medium",
      format: betaZodOutputFormat(opts.schema),
    },
    // If a safety classifier declines, the API retries on a fallback model
    // inside the same call instead of returning an empty answer.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });

  if (response.stop_reason === "refusal") {
    throw new Error("Claude declined this request.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("The answer was cut off (max_tokens). Try a shorter input.");
  }
  if (response.parsed_output == null) {
    throw new Error("Claude returned output that did not match the expected format.");
  }
  return response.parsed_output as z.infer<S>;
}

export function errorMessage(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "The Anthropic API key was rejected.";
  if (err instanceof Anthropic.RateLimitError) return "Claude is rate limited right now. Try again in a minute.";
  if (err instanceof Anthropic.APIError) return `Claude API error: ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}
