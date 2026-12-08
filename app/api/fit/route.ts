import { checkFit } from "@/lib/agent";
import { handler } from "@/lib/route";
import type { Profile } from "@/lib/types";

export const maxDuration = 120;

export const POST = handler<{ profile: Profile; jobText: string }>(async ({ profile, jobText }) =>
  checkFit(profile, String(jobText ?? "")),
);
