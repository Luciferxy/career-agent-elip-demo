import { NextResponse } from "next/server";
import { errorMessage, hasClaude } from "./llm";
import { GithubError } from "./github";

/** Wrap a route handler: JSON in, JSON out, readable errors. */
export function handler<T>(fn: (body: T) => Promise<unknown>) {
  return async (req: Request) => {
    try {
      const body = (await req.json().catch(() => ({}))) as T;
      const data = await fn(body);
      return NextResponse.json({ ok: true, mode: hasClaude() ? "claude" : "mock", data });
    } catch (err) {
      const status = err instanceof GithubError ? err.status : 500;
      console.error(err);
      return NextResponse.json({ ok: false, error: errorMessage(err) }, { status: status >= 400 ? status : 500 });
    }
  };
}
