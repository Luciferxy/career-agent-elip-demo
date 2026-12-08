import { analyzeGithub } from "@/lib/agent";
import { fetchGithubStats } from "@/lib/github";
import { handler } from "@/lib/route";

export const maxDuration = 120;

export const POST = handler<{ username: string; resumeText?: string }>(async ({ username, resumeText }) => {
  const stats = await fetchGithubStats(String(username ?? ""));
  return analyzeGithub(stats, resumeText ?? "");
});
