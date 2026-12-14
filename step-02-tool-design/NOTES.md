# Step 02 notes: designing good tools

**Live MCP URL:** https://learn-mcp-step-02.work-cloudex.workers.dev/mcp

The step 1 server, turned into a notes toolset for Stockroom's sales reps: `list_notes`, `get_note`, `create_note` and `delete_note`, with the notes stored in Workers KV. There is no sign-in until step 4, so anyone with the URL can read or delete these notes: only made-up notes go in.

## How it works

- `src/notes-store.ts` is the only file that knows how notes are stored: one KV key per note (`note:<id>`), with a short summary in the key's metadata so `list_notes` needs one KV call per page.
- `src/index.ts` registers the four tools. Each has a description written for the model (what it does, when to use it, what to call next), a Zod input schema, a Zod output schema and annotations.
- The KV namespace `learn-mcp-step-02-notes` is bound as `NOTES` and is used by step 2 only. The notes live in KV, not in the Worker's memory, because Cloudflare runs many copies of the Worker and memory is lost between requests.
- `npm run dev` and the tests use a local copy of KV (no `"remote": true`), so they never touch the live notes.
- `src/bad-tool.ts` is a deliberately bad version (one vague `notes` tool), never registered. `TOOL-DESIGN.md` compares it with the good tools.

## Run, test and deploy

```bash
cd step-02-tool-design
npm install
npm run typecheck   # wrangler types && tsc
npm test            # 8 tests in the Workers runtime, local KV
npm run dev         # local server at http://localhost:8787/mcp
npm run deploy      # Worker learn-mcp-step-02
```

## Test results (14 December 2026)

- Type-check passes. `npm test`: 8 of 8 pass (create, read, list, delete; 20 notes saved at once; paging; bad input refused; missing note and bad cursor give recoverable errors; annotations; 404 outside `/mcp`).
- Live server: `tools/list` shows `list_notes` and `get_note` as `readOnlyHint`, and `delete_note` as `destructiveHint`. A made-up cursor on live KV returns the recoverable "call list_notes again without a cursor" error. (Local KV ignores a made-up cursor instead, so the test only checks that it never crashes.)

## Tool selection in Claude and ChatGPT

Five prompts that don't name any tool:

| Prompt | ChatGPT | Claude |
| --- | --- | --- |
| Log that I called Ali at Karachi Foods today. He wants a price list by Friday 18 December. | `create_note`, follow-up 2026-12-18 | |
| Hamza from Lahore Traders messaged me on WhatsApp asking for a 10% discount, save that. | | First saved it to Claude's own memory, not my server. Used `create_note` only after I said so |
| Add a sales note for Lahore Traders: Hamza messaged on WhatsApp asking for a 10% discount. | | `create_note` straight away, kind `whatsapp` (incognito chat, after the description change) |
| What notes do we have so far? | `list_notes`, both notes | |
| Show me the full Karachi Foods note. | `get_note`, full note with its id | |
| Remove the Lahore Traders note. | `delete_note` (didn't ask to confirm) |  |

The fix for the Claude miss: the `create_note` description now uses the words users type (save, messaged, WhatsApp, discount request) and says to save customer notes with this tool rather than in personal memory. See `claude.png` and `chatgpt.png`.

## My own change

I added whatsapp in index.ts and notes-store.ts because in Pakistan mostly reps uses Whatsapp to communicate with customers.

## What I learned about tool design

A Good tool must contain clear name, description with signals instead of Vague noise, I connected the tool to Claude and Chatgpt. Claude was saving notes to its own memory instead of using MCP Tool so I asked Claude to rewrite the description to more signalized. and then it worked.

## Reflection


- What I learned: How to design a Good Tool.
- What was hard and how I got past it: Claude was not calling tool so I asked claude to rewrite tool description to more signalized instead of noisy or vague.
- What I will learn next on my own: Resources and Prompt
