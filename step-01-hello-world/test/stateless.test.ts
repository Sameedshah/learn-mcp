import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// Every 2026-07-28 request carries its own protocol version and client
// capabilities in _meta, because there is no initialize handshake.
const META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1.0.0" },
};

async function callTool(id: number, name: string, args: Record<string, unknown>) {
  const response = await exports.default.fetch("https://example.com/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": "tools/call",
      "mcp-name": name,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name, arguments: args, _meta: META },
    }),
  });
  expect(response.status).toBe(200);
  return (await response.json()) as {
    id: number;
    result: { isError?: boolean; content: { text: string }[]; structuredContent?: Record<string, unknown> };
  };
}

describe("learn-mcp-step-01", () => {
  it("answers 20 concurrent greet calls, each with its own name", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `Person ${i}`);
    const replies = await Promise.all(names.map((name, i) => callTool(i, "greet", { name })));

    replies.forEach((reply, i) => {
      expect(reply.id).toBe(i);
      expect(reply.result.structuredContent).toEqual({ greeting: `Hello, ${names[i]}! Welcome to Stockroom.` });
    });
  });

  it("returns the time in a given zone", async () => {
    const reply = await callTool(1, "get_time", { timezone: "Asia/Karachi" });
    expect(reply.result.isError).toBeFalsy();
    expect(reply.result.structuredContent?.timezone).toBe("Asia/Karachi");
  });

  it("returns a recoverable error for an unknown time zone", async () => {
    const reply = await callTool(1, "get_time", { timezone: "Mars/Olympus" });
    expect(reply.result.isError).toBe(true);
    expect(reply.result.content[0]?.text).toContain("not a valid IANA time zone");
  });

  it("rejects an empty name before the tool runs", async () => {
    const reply = await callTool(1, "greet", { name: "   " });
    expect(reply.result.isError).toBe(true);
  });

  it("answers 404 outside /mcp", async () => {
    const response = await exports.default.fetch("https://example.com/");
    expect(response.status).toBe(404);
  });
});
