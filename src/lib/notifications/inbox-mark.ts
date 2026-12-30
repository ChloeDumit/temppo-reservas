import "server-only";
import { randomUUID } from "node:crypto";
import { readMark, writeMark } from "@/lib/marks";
import { signPayload, verifyPayload } from "@/lib/crypto/secret-box";

/*
  Lets the bell ask "anything new?" every half minute without the database.
  Each person's inbox has a mark that changes when the inbox does; the panel
  keeps the last one it saw and only loads the list when it differs.

  Checking who is asking would itself be a query, so the list comes with a
  signed pass naming its reader. The pass only ever answers "changed or not".
*/

const PASS_TTL_SECONDS = 12 * 3600;
const markKey = (userId: string) => `inbox/${userId}`;

/** Call after adding to someone's inbox, or marking it read. */
export async function inboxChanged(userId: string) {
  await writeMark(markKey(userId), randomUUID());
}

/** The current mark, "" when there is none, null when marks are unavailable. */
export async function inboxMark(userId: string): Promise<string | null> {
  const mark = await readMark(markKey(userId));
  return mark === undefined ? null : (mark ?? "");
}

export function inboxPass(userId: string) {
  return signPayload({ inboxOf: userId }, PASS_TTL_SECONDS);
}

export function readInboxPass(pass: string | null): string | null {
  return verifyPayload<{ inboxOf?: string }>(pass)?.inboxOf ?? null;
}
