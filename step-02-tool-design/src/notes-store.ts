import { z } from "zod";

// Everything about how notes are stored in Workers KV lives in this file, so
// the tools in index.ts never deal with keys, JSON or cursors directly.

export const NOTE_KINDS = ["call", "visit", "email", "whatsapp", "other"] as const;

// One schema per shape gives us the TypeScript type, the runtime check and the
// JSON Schema the model sees, all from the same source.
export const noteSchema = z.object({
  id: z.uuid(),
  account: z.string(),
  kind: z.enum(NOTE_KINDS),
  text: z.string(),
  followUpOn: z.iso.date().nullable(),
  createdAt: z.iso.datetime(),
});
export type Note = z.infer<typeof noteSchema>;

// What list_notes returns for each note: everything except the full text,
// which can be long, plus a short preview. Small results save the model's context.
export const noteSummarySchema = noteSchema.omit({ text: true }).extend({ preview: z.string() });
export type NoteSummary = z.infer<typeof noteSummarySchema>;

export type NewNote = Pick<Note, "account" | "kind" | "text"> & { followUpOn?: string | undefined };

const KEY_PREFIX = "note:";
const keyFor = (id: string) => `${KEY_PREFIX}${id}`;

function toSummary(note: Note): NoteSummary {
  const { text, ...rest } = note;
  const preview = text.length > 80 ? `${text.slice(0, 77)}...` : text;
  return { ...rest, preview };
}

export async function createNote(kv: KVNamespace, input: NewNote): Promise<Note> {
  const note: Note = {
    id: crypto.randomUUID(),
    account: input.account,
    kind: input.kind,
    text: input.text,
    followUpOn: input.followUpOn ?? null,
    createdAt: new Date().toISOString(),
  };
  // The summary rides along as KV metadata, so list_notes can show every note
  // from one list() call instead of reading each note separately.
  await kv.put(keyFor(note.id), JSON.stringify(note), { metadata: toSummary(note) });
  return note;
}

export async function getNote(kv: KVNamespace, id: string): Promise<Note | null> {
  const stored = await kv.get(keyFor(id), "json");
  if (stored === null) return null;
  // Data read back from storage is checked like any other input.
  const parsed = noteSchema.safeParse(stored);
  return parsed.success ? parsed.data : null;
}

export async function deleteNote(kv: KVNamespace, id: string): Promise<boolean> {
  // KV's delete() succeeds even for a missing key, so check first: the model
  // should be told when the id it sent matches no note.
  if ((await getNote(kv, id)) === null) return false;
  await kv.delete(keyFor(id));
  return true;
}

export class InvalidCursorError extends Error {}

export async function listNotes(
  kv: KVNamespace,
  options: { limit: number; cursor?: string | undefined },
): Promise<{ notes: NoteSummary[]; nextCursor: string | null }> {
  let page: KVNamespaceListResult<unknown, string>;
  try {
    page = await kv.list({ prefix: KEY_PREFIX, limit: options.limit, cursor: options.cursor });
  } catch (error) {
    // A cursor the model made up, or one that has expired, is the caller's
    // mistake, so report it as such. Any other failure is a real error.
    if (options.cursor !== undefined) throw new InvalidCursorError();
    throw error;
  }

  const notes = page.keys
    .map((key) => noteSummarySchema.safeParse(key.metadata))
    .filter((result) => result.success)
    .map((result) => result.data)
    // KV lists keys in id order, which is random, so show the newest first.
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { notes, nextCursor: page.list_complete ? null : page.cursor };
}
