import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// These tests run in the Workers runtime against a LOCAL copy of the NOTES KV
// namespace, so they never touch the live notes.

// Every 2026-07-28 request carries its own protocol version and client
// capabilities in _meta, because there is no initialize handshake.
const META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1.0.0" },
};

type ToolResult = {
  isError?: boolean;
  content: { text: string }[];
  structuredContent?: Record<string, any>; // any: each tool returns a different shape
};

async function rpc(method: string, params: Record<string, unknown>, name?: string) {
  const response = await exports.default.fetch("https://example.com/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": method,
      ...(name ? { "mcp-name": name } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: META } }),
  });
  expect(response.status).toBe(200);
  return ((await response.json()) as { result: any }).result; // any: the JSON-RPC result varies by method
}

const callTool = (name: string, args: Record<string, unknown>) =>
  rpc("tools/call", { name, arguments: args }, name) as Promise<ToolResult>;

const newNote = (account: string) =>
  callTool("create_note", { account, kind: "call", text: `Called ${account} about the price list.` });

describe("learn-mcp-step-02 notes tools", () => {
  it("creates, reads, lists and deletes a note", async () => {
    const created = await callTool("create_note", {
      account: "Karachi Foods",
      kind: "call",
      text: "Called Ali, wants a price list on Friday.",
      followUpOn: "2026-12-18",
    });
    expect(created.isError).toBeFalsy();
    const id = created.structuredContent?.note.id;

    const read = await callTool("get_note", { id });
    expect(read.structuredContent?.note).toMatchObject({
      account: "Karachi Foods",
      text: "Called Ali, wants a price list on Friday.",
      followUpOn: "2026-12-18",
    });

    const listed = await callTool("list_notes", {});
    expect(listed.structuredContent?.notes.map((n: { id: string }) => n.id)).toContain(id);

    const deleted = await callTool("delete_note", { id });
    expect(deleted.structuredContent).toEqual({ deleted: true, id });

    const gone = await callTool("get_note", { id });
    expect(gone.isError).toBe(true);
  });

  it("saves 20 notes sent at once, each under its own id", async () => {
    const accounts = Array.from({ length: 20 }, (_, i) => `Account ${i}`);
    const created = await Promise.all(accounts.map(newNote));
    const ids = new Set(created.map((r) => r.structuredContent?.note.id));
    expect(ids.size).toBe(20);

    // Each note is read back from KV, not from memory, with its own account.
    const read = await Promise.all(created.map((r) => callTool("get_note", { id: r.structuredContent?.note.id })));
    read.forEach((r, i) => expect(r.structuredContent?.note.account).toBe(accounts[i]));
  });

  it("pages through notes with a cursor", async () => {
    const created = await Promise.all(["A", "B", "C"].map(newNote));
    const firstPage = await callTool("list_notes", { limit: 2 });
    expect(firstPage.structuredContent?.notes).toHaveLength(2);
    expect(firstPage.structuredContent?.nextCursor).toEqual(expect.any(String));

    const seen: string[] = [];
    let page = firstPage;
    for (;;) {
      seen.push(...page.structuredContent?.notes.map((n: { id: string }) => n.id));
      const cursor = page.structuredContent?.nextCursor;
      if (!cursor) break;
      page = await callTool("list_notes", { limit: 2, cursor });
    }
    for (const r of created) expect(seen).toContain(r.structuredContent?.note.id);
  });

  it("rejects bad input before the tool runs", async () => {
    const badKind = await callTool("create_note", { account: "Karachi Foods", kind: "fax", text: "Sent a fax." });
    expect(badKind.isError).toBe(true);
    const emptyText = await callTool("create_note", { account: "Karachi Foods", kind: "call", text: "   " });
    expect(emptyText.isError).toBe(true);
    const badDate = await callTool("create_note", { account: "Karachi Foods", kind: "call", text: "Hi", followUpOn: "Friday" });
    expect(badDate.isError).toBe(true);
    const badId = await callTool("get_note", { id: "note-1" });
    expect(badId.isError).toBe(true);
  });

  it("tells the model how to recover when a note doesn't exist", async () => {
    const missing = crypto.randomUUID();
    for (const tool of ["get_note", "delete_note"]) {
      const result = await callTool(tool, { id: missing });
      expect(result.isError).toBe(true);
      expect(result.content[0]?.text).toContain("Call list_notes");
    }
  });

  it("never crashes on a made-up cursor", async () => {
    // The local KV used in tests ignores a cursor it doesn't recognise and
    // returns a normal page; live KV may refuse it instead. Either way the
    // model must get a usable answer, never an opaque failure.
    const result = await callTool("list_notes", { cursor: "made-up-cursor" });
    if (result.isError) {
      expect(result.content[0]?.text).toContain("without a cursor");
    } else {
      expect(result.structuredContent?.notes).toEqual(expect.any(Array));
    }
  });

  it("marks read tools read-only and delete_note destructive", async () => {
    const { tools } = await rpc("tools/list", {});
    const hints = Object.fromEntries(tools.map((t: { name: string; annotations: object }) => [t.name, t.annotations]));
    expect(Object.keys(hints).sort()).toEqual(["create_note", "delete_note", "get_note", "list_notes"]);
    expect(hints.list_notes).toMatchObject({ readOnlyHint: true });
    expect(hints.get_note).toMatchObject({ readOnlyHint: true });
    expect(hints.create_note).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    expect(hints.delete_note).toMatchObject({ readOnlyHint: false, destructiveHint: true });
  });

  it("answers 404 outside /mcp", async () => {
    const response = await exports.default.fetch("https://example.com/");
    expect(response.status).toBe(404);
  });
});
