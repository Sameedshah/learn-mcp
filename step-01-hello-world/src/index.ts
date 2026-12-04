import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

// Builds a fresh MCP server for ONE request. The handler below calls this on
// every request, so nothing about one caller can leak into another's answer,
// and any copy of the Worker can serve any request (the 2026-07-28 spec has no
// sessions).
function buildServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-01", version: "1.0.0" });

  server.registerTool(
    "greet",
    {
      title: "Greet someone",
      description:
        "Return a short, friendly greeting for one person. Use this when the user asks you to greet or say hello to someone by name.",
      inputSchema: z.object({
        name: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .describe("The name of the person to greet, for example 'Ayesha'."),
      }),
      outputSchema: z.object({ greeting: z.string() }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ name }) => {
      const output = { greeting: `Hello, ${name}! Welcome to Stockroom.` };
      return {
        content: [{ type: "text", text: output.greeting }],
        structuredContent: output,
      };
    },
  );

  server.registerTool(
    "get_time",
    {
      title: "Get the current time",
      description:
        "Return the current date and time, in a given IANA time zone (for example 'Asia/Karachi' or 'Europe/London'), or in UTC if none is given. Use this when the user asks what time or date it is somewhere.",
      inputSchema: z.object({
        timezone: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .optional()
          .describe("Optional IANA time zone name, such as 'Asia/Karachi'. Defaults to 'UTC'."),
      }),
      outputSchema: z.object({
        timezone: z.string(),
        localTime: z.string(),
        utcIso: z.string(),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ timezone }) => {
      const zone = timezone ?? "UTC";
      const now = new Date();
      let localTime: string;
      try {
        localTime = new Intl.DateTimeFormat("en-GB", {
          timeZone: zone,
          dateStyle: "full",
          timeStyle: "long",
        }).format(now);
      } catch {
        // An unknown zone is the caller's mistake, so return a recoverable error
        // the model can fix, instead of throwing an opaque one.
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `"${zone}" is not a valid IANA time zone. Try a name like "Asia/Karachi" or "UTC".`,
            },
          ],
        };
      }
      const output = { timezone: zone, localTime, utcIso: now.toISOString() };
      return {
        content: [{ type: "text", text: `It is ${localTime} (${zone}).` }],
        structuredContent: output,
      };
    },
  );

  return server;
}

// Created once, when the Worker starts. It holds no request data: for each
// request it calls buildServer() and answers that one request.
const mcpHandler = createMcpHandler(buildServer, { route: "/mcp" });

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/mcp") {
      return mcpHandler(request, env, ctx);
    }
    return new Response("learn-mcp-step-01: the MCP endpoint is at /mcp\n", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
