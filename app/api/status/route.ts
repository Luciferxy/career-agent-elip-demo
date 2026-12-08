import { NextResponse } from "next/server";
import { BASE_URL, hasAI, MODEL } from "@/lib/llm";

export function GET() {
  return NextResponse.json({
    mode: hasAI() ? "ai" : "mock",
    provider: "NVIDIA NIM",
    model: MODEL || null,
    hosted: BASE_URL.includes("integrate.api.nvidia.com"),
    githubToken: Boolean(process.env.GITHUB_TOKEN),
  });
}
