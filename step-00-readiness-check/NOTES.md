# Step 00 notes: readiness check

## Tool versions (checked 4 December 2026, Linux)

| Tool | Version | OK? |
| --- | --- | --- |
| Node.js | v24.22.3 | Yes (24.22.1 or later needed) |
| npm | 11.19.1 | Yes |
| git | 2.53.0 | Yes |
| Wrangler (`npx wrangler --version`) | 4.171.0 | Yes |

GitHub Desktop has no official Linux build, so I do my own Git work (commit, tag, push) with `git` in my terminal. Claude never commits or pushes.

## The seven checks

| Check | Passed? | How it was checked |
| --- | --- | --- |
| 1. Git and GitHub | In progress | I cloned my fork myself with `git clone`. Commit, tag `step-00-done` and push still to do, by me. |
| 2. The terminal | Ran with Claude | `export STOCKROOM_ENV=dev` then `echo` printed `dev`. A fresh shell printed nothing, because an exported variable only lives in that shell session and its child processes. |
| 3. Reading TypeScript | Reviewed with Claude | `quantity: 2.5` fails `.int()` so it returns `ok: false` before any request; `await` waits for the `fetch` promise; a 404 returns `ok: false, "Stock service answered 404"`. |
| 4. HTTP, JSON and APIs | Ran with Claude | Status `HTTP/2 200`, `content-type: application/json; charset=utf-8`, `"default_branch": "main"`. A repo that doesn't exist returned `404`. |
| 5. SQL basics | Ran with Claude | Result is one row, `Karachi Foods \| 500` (checked in SQLite). `customers.id` is the primary key; `orders.customer_id` is a foreign key to it. |
| 6. Keeping secrets safe | Reviewed with Claude | `.gitignore` lines 11 to 13 ignore `.dev.vars` and `.dev.vars.*` but keep `.dev.vars.example`. Locally a Worker reads `NEON_URL` from `.dev.vars`; in production from `wrangler secret put NEON_URL`. A leaked key gets rotated (new key, old one revoked) first. |
| 7. Working with Claude | In progress | Working in the Code tab of Claude Desktop (the fallback), with the rule that Claude never commits or pushes. The `build-mcp-server` skill question is still to do. |

"Ran with Claude" and "Reviewed with Claude" mean Claude ran the commands or explained the answers and I checked them, rather than a fully solo test.

## Reflection

<!-- Write these three lines yourself, in your own words. -->
- What I learned: I learned that 200 is client's request succeeded and the server returned the expected response. 
- What was hard and how I got past it: Tag mixup was hard. and i learned how it works with commits ID then i made -v2 and -v3 tags. 
- What I will learn next on my own: How to design a Good Tool
