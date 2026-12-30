import "server-only";

/*
  Small notes kept outside Postgres, so a question asked all day long ("any
  news for this bell?", "is there anything to sweep?") can be answered while
  the database sleeps. Neon bills for every hour the database is awake, and a
  single query keeps it up for five more minutes.

  They live in Netlify Blobs, which comes with the site. A mark is only ever a
  hint about when to look at the database, never the data itself. Anywhere
  without Blobs (a laptop, another host) every read answers `undefined`, and
  callers must then go to the database as if there were no marks.
*/

const STORE = "marks";

async function store() {
  const { getStore } = await import("@netlify/blobs");
  // Throws where there is no Blobs environment; strong, so a mark just
  // written is seen by the very next read.
  return getStore({ name: STORE, consistency: "strong" });
}

/** The mark's value, null when it was never set, undefined when marks are unavailable. */
export async function readMark(key: string): Promise<string | null | undefined> {
  try {
    return await (await store()).get(key, { type: "text" });
  } catch {
    return undefined;
  }
}

/** Keys under a prefix, or undefined when marks are unavailable. */
export async function listMarks(prefix: string): Promise<string[] | undefined> {
  try {
    const { blobs } = await (await store()).list({ prefix });
    return blobs.map((b) => b.key);
  } catch {
    return undefined;
  }
}

/** Never throws: whatever it is noting has already happened. */
export async function writeMark(key: string, value: string) {
  try {
    await (await store()).set(key, value);
  } catch (error) {
    if (process.env.NODE_ENV === "production") console.error("[marks] write failed", key, error);
  }
}

export async function clearMarks(keys: string[]) {
  try {
    const s = await store();
    await Promise.all(keys.map((key) => s.delete(key)));
  } catch (error) {
    console.error("[marks] clear failed", error);
  }
}
