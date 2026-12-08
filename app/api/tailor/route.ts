import { tailorResume } from "@/lib/agent";
import { handler } from "@/lib/route";
import type { Profile } from "@/lib/types";

export const maxDuration = 120;

export const POST = handler<{ profile: Profile; job: { title: string; company: string; description: string } }>(
  async ({ profile, job }) => tailorResume(profile, job),
);
