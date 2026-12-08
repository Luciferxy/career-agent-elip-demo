import { rankJobs, searchTerms } from "@/lib/agent";
import { gatherJobs } from "@/lib/jobs";
import { handler } from "@/lib/route";
import type { Profile } from "@/lib/types";

export const maxDuration = 120;

export const POST = handler<{ profile: Profile; query?: string }>(async ({ profile, query }) => {
  const pool = await gatherJobs(searchTerms(profile, query));
  return rankJobs(profile, pool);
});
