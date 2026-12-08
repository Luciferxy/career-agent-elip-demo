import { NextResponse } from "next/server";
import { hasClaude, MODEL } from "@/lib/llm";

export function GET() {
  return NextResponse.json({ mode: hasClaude() ? "claude" : "mock", model: MODEL, githubToken: Boolean(process.env.GITHUB_TOKEN) });
}
