import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

// A DELIBERATELY BAD notes tool, kept only for the comparison in
// TOOL-DESIGN.md. It is never registered on the live server: index.ts does not
// import this file. Every problem here is fixed by the four tools in index.ts.
export function registerBadNotesTool(server: McpServer): void {
  server.registerTool(
    // Bad: a vague name that matches nothing a user says ("save a note about…").
    "notes",
    {
      // Bad: no title, no description, so the model must guess what it does.
      inputSchema: z.object({
        // Bad: a free-text "action" instead of one tool per action. The model
        // has to guess the magic words "add", "get", "del" and "all".
        action: z.string(),
        // any: this is the point of the bad example. Anything is accepted, so
        // mistakes are only found after the call, if at all.
        data: z.any(),
      }),
      // Bad: no annotations, so the host can't tell that "del" removes data
      // and won't ask the user before deleting.
    },
    async ({ action, data }) => {
      if (action === "add") {
        const id = String(Date.now());
        await env.NOTES.put(`bad:${id}`, JSON.stringify(data));
        // Bad: text only, no structured result the model or a UI can rely on.
        return { content: [{ type: "text", text: "ok" }] };
      }
      if (action === "get") {
        const note = await env.NOTES.get(`bad:${data}`);
        // Bad: a missing note returns "null", which the model may read as a note.
        return { content: [{ type: "text", text: String(note) }] };
      }
      if (action === "del") {
        await env.NOTES.delete(`bad:${data}`);
        return { content: [{ type: "text", text: "ok" }] };
      }
      // Bad: an opaque thrown error that doesn't say what to try instead.
      throw new Error("bad action");
    },
  );
}
