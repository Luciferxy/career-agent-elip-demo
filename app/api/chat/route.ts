import { chatTurn } from "@/lib/agent";
import { handler } from "@/lib/route";
import type { ChatTurn, Profile } from "@/lib/types";

export const POST = handler<{ history: ChatTurn[]; message: string; profile: Profile }>(async (b) =>
  chatTurn(b.history ?? [], String(b.message ?? ""), b.profile),
);
