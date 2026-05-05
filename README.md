# QQ Summary Bot

QQ Summary Bot is a two-runtime TypeScript system for QQ group knowledge capture, daily digest generation, and lightweight in-group AI replies.

It is designed around one monitored QQ group:

- `NapCatQQ` receives group events and sends QQ replies
- a Node.js `sync-agent` forwards messages, polls tasks, and runs long summary jobs
- a `Cloudflare Worker` stores data in `D1`, handles chat APIs, schedules reports, and prepares delivery payloads
- the system sends a short private summary first, then a PDF report

## What It Does

- Monitors one designated QQ group
- Stores raw messages for later summarization
- Supports in-group `/testseed` and `@bot` chat replies
- Builds two daily reports:
  - `15:00` Asia/Shanghai: summarizes `00:00-14:59`
  - `23:59` Asia/Shanghai: summarizes `15:00-23:58`
- Produces:
  - a short text digest
  - a full PDF report
- Adds optional web enrichment for:
  - related resources
  - latest background
  - extended reading

## Architecture

The project is split into two services.

### `worker/`

Cloudflare Worker responsibilities:

- message ingestion API
- group chat command API
- D1 persistence
- summary job creation and completion
- delivery task creation
- report HTML / PDF generation
- scheduled triggers

Important directories:

- `worker/src/routes/`: API route handlers
- `worker/src/lib/`: auth, DB access, chat logic, summary logic, PDF helpers, model clients
- `worker/schema/`: D1 migrations
- `worker/test/`: Worker-side tests

### `server/`

Node.js sync-agent responsibilities:

- receives NapCat webhook events
- forwards raw messages to the Worker
- polls pending delivery tasks
- sends QQ private text and PDF
- runs long summary generation on the server side to avoid Worker timeout issues

Important directories:

- `server/src/`: sync-agent source
- `server/test/`: server-side tests

### `deploy/`

Deployment assets:

- Docker Compose stack
- server Dockerfile
- local env templates

### `docs/`

Project specs, plans, handoff notes, and operations docs.

## Runtime Flow

### Realtime group reply

1. A user sends `/testseed ...` or `@bot ...` in the QQ group.
2. NapCat posts the event to `sync-agent`.
3. `sync-agent` calls the Worker chat API.
4. The Worker chooses:
   - a stateless fast-path reply for common questions, or
   - a contextual model-generated reply using recent turns
5. `sync-agent` sends the final text back through NapCat.

### Daily summary

1. Cloudflare Cron creates a summary job at `15:00` and `23:59` Asia/Shanghai.
2. `sync-agent` picks up pending jobs.
3. `sync-agent` fetches the relevant messages and generates the long-form summary.
4. The Worker stores the result and creates a delivery task.
5. `sync-agent` polls deliveries and sends:
   - private text summary
   - PDF report

## Tech Stack

- TypeScript
- Node.js
- Cloudflare Workers
- Cloudflare D1
- Cloudflare Browser binding
- NapCatQQ
- Docker Compose
- Vitest

## Local Development

### Worker

```bash
cd worker
npm install
npm test
npm run typecheck
npm run dev
```

### Server

```bash
cd server
npm install
npm test
npm run typecheck
npm run build
npm start
```

## Cloudflare Setup

From `worker/`:

1. Configure `wrangler.jsonc`
2. Create or bind a D1 database
3. Apply migrations
4. Set Worker secrets
5. Deploy

Typical commands:

```bash
cd worker
npm install
npm run typecheck
npm test
npm run deploy
```

Common Worker secrets:

- `AGENT_TOKEN`
- `VOLCENGINE_API_KEY`
- `VOLCENGINE_MODEL`
- `VOLCENGINE_CHAT_MODEL` (optional)
- `REPORT_RECIPIENT_QQ`
- `MONITORED_GROUP_ID`
- `TAVILY_API_KEY` (optional)

## Server Deployment

The server is intended to run in an isolated directory such as:

```bash
/opt/qq-learning-bot
```

Typical deploy flow:

1. Package `server/` and `deploy/`
2. Upload to the Ubuntu server
3. Extract into `/opt/qq-learning-bot`
4. Rebuild only `sync-agent`
5. Do not restart `NapCat` unless login recovery is required

## Commands

### Worker

```bash
cd worker
npm test
npm run typecheck
npm run dev
npm run deploy
```

### Server

```bash
cd server
npm test
npm run typecheck
npm run build
npm start
```

## Testing

This repo uses `Vitest`.

- Worker tests: `worker/test/`
- Server tests: `server/test/`

Before shipping changes, run:

```bash
cd worker && npm test && npm run typecheck
cd server && npm test && npm run typecheck && npm run build
```

## Security

- Do not commit real secrets
- Keep local deployment secrets in ignored files under `deploy/`
- Manage Cloudflare secrets through Wrangler
- Avoid restarting NapCat casually, because it can drop the QQ login state

## Repository Notes

- Generated directories such as `node_modules/`, `server/dist/`, and `.tmp/` should not be edited manually
- Long-running summaries are intentionally generated on the server side, not inside the Worker
- The system is optimized for:
  - fast first replies in group chat
  - reliable scheduled summaries
  - isolated deployment from other projects on the same server
