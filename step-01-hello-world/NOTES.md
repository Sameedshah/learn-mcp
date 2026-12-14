# Step 01 notes: Hello World MCP server

**Live MCP URL:** https://learn-mcp-step-01.work-cloudex.workers.dev/mcp

A minimal remote MCP server on Cloudflare Workers with two tools, `greet` and `get_time`, served over Streamable HTTP at `/mcp` with no sign-in yet.

## How it works

- `src/index.ts` creates Cloudflare's stateless `createMcpHandler` (from `agents/mcp/server`) **once**, when the Worker starts.
- For **every request**, the handler calls `buildServer()`, which builds a fresh `McpServer` (MCP SDK v2, `@modelcontextprotocol/server` 2.4.0) and registers the two tools. Nothing about a request is kept in module scope, so any copy of the Worker can answer any request.
- `greet` takes a required `name` (1 to 100 characters). `get_time` takes an optional IANA `timezone` and returns a recoverable error (`isError: true`) for an unknown zone instead of throwing.
- Requests outside `/mcp` get a 404.

## Run, test and deploy

```bash
cd step-01-hello-world
npm install
npm run typecheck   # wrangler types && tsc (TypeScript 7, no emit)
npm test            # Vitest in the Workers runtime: 5 tests
npm run dev         # local server at http://localhost:8787/mcp
npm run deploy      # wrangler deploy, Worker learn-mcp-step-01
```

Inspect the local or live server with the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector --cli http://localhost:8787/mcp --transport http --method tools/list
```

## Test results (4 December 2026)

- Type-check passes.
- `npm test`: 5 of 5 pass, including 20 concurrent `greet` calls that each return their own name.
- Local and live server answer `tools/list`, `greet` and `get_time`, for both 2026-07-28 requests and older clients that still send `initialize`.
- MCP Inspector CLI lists both tools and calls `greet` on the live URL.

## Connected clients

- Claude: added as a custom connector (Customize, Connectors, Add custom connector, no OAuth) on 4 December 2026. The prompt "Use the greet tool to greet Ayesha." loaded `learn-mcp-step-01`, called `greet` with "Ayesha" and returned "Hello, Ayesha! Welcome to Stockroom." See `claude.png`.
- ChatGPT: added as a custom MCP server (Settings, Plugins, Add custom MCP server, no authentication) on 4 December 2026. The prompt "Use the greet tool to greet Ayesha." called `greet` and returned "Hello, Ayesha! Welcome to Stockroom." See `chatgpt.png`.

## In my words
The MCP Server is built inside the factory so that each new server's instance has its own independent state, tools, resources and its own request. If it were created once at the Module Level, it could cause transport issues and state conflicts. Using a Factory ensures proper isolation. The test sends 20 greet calls at once, and each one gets its own name back


## Reflection

<!-- Three lines in your own words. -->
- What I learned: MCP is a Model Context Protocol: a Bridge to connect external softwares to Claude or Chatgpt as Tool Calling with Customized read and write access.
- What was hard and how I got past it: I ran npm test and git restore from wrong folder, got errors and fixed it by learning that commands run from the folder i'm in.
- What I will learn next on my own: How to design a good Tool
