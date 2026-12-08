import { analyzeGithub, shortlist } from "@/lib/agent";
import { fetchGithubStats } from "@/lib/github";
import { handler } from "@/lib/route";
import type { GithubInsights } from "@/lib/types";

export const maxDuration = 300;

export const POST = handler<{ role: string; usernames: string[] }>(async ({ role, usernames }) => {
  const list = (usernames ?? []).map((u) => u.trim()).filter(Boolean).slice(0, 8);
  if (!role?.trim()) throw new Error("Describe the role first.");
  if (list.length === 0) throw new Error("Add at least one GitHub username.");
  const people: GithubInsights[] = [];
  const skipped: string[] = [];
  for (const u of list) {
    try {
      people.push(await analyzeGithub(await fetchGithubStats(u), ""));
    } catch (e) {
      skipped.push(`${u}: ${(e as Error).message}`);
    }
  }
  if (people.length === 0) throw new Error(`No candidates could be loaded. ${skipped.join("; ")}`);
  return { entries: await shortlist(role, people), people, skipped };
});
