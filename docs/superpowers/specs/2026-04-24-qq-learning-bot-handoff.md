# QQ Learning Bot AI Handoff

## Purpose

This document is for another AI session to take over deployment, debugging, or production updates for the QQ learning bot project in `E:\duihua`.

It includes:

- Current architecture and live resources
- Where to find server access details
- Where to find secrets
- How to deploy Worker and server changes
- How to backfill a missing summary
- How to verify delivery

It intentionally does **not** duplicate raw secret values. Another AI on the same machine can read the referenced local files when needed.

## Project Layout

- Workspace root: `E:\duihua`
- Worker code: `E:\duihua\worker`
- Server sync-agent code: `E:\duihua\server`
- Deploy files: `E:\duihua\deploy`
- Design doc: [2026-04-23-qq-learning-bot-design.md](E:\duihua\docs\superpowers\specs\2026-04-23-qq-learning-bot-design.md)
- Implementation plan: [2026-04-23-qq-learning-bot.md](E:\duihua\docs\superpowers\plans\2026-04-23-qq-learning-bot.md)

## Live Architecture

The system is split into two runtimes:

1. Cloudflare Worker
   - Stores messages in D1
   - Exposes ingestion, chat, delivery, and summary job APIs
   - Builds report HTML and delivery task records
   - Handles web enrichment

2. Ubuntu server
   - Runs `NapCat` in Docker for QQ connectivity
   - Runs `sync-agent` in Docker for:
     - forwarding messages to Cloudflare
     - polling pending deliveries
     - generating long-running summaries on the server side
     - sending QQ text + PDF

Important: long-running summary generation was moved off Worker and onto the server because the Volcengine coding endpoint is too slow for Worker background execution.

## Current Live Resources

### Cloudflare

- Worker name: `qq-learning-bot`
- Worker URL: [https://qq-learning-bot.qq-learning-bot.workers.dev](https://qq-learning-bot.qq-learning-bot.workers.dev)
- Worker config file: [wrangler.jsonc](E:\duihua\worker\wrangler.jsonc)
- D1 database name: `qq-learning-bot`
- D1 database id: `bd0ffed6-2ebe-46ea-b9cf-c8f9ae4d42fc`
- D1 binding name: `DB`
- Browser binding: `BROWSER`
- Timezone var: `Asia/Shanghai`
- Cron triggers:
  - `0 7 * * *`
  - `59 15 * * *`

### Server

- Public IP: `124.156.187.90`
- SSH user: `ubuntu`
- Deploy root on server: `/opt/qq-learning-bot`
- Docker compose file on server: `/opt/qq-learning-bot/deploy/docker-compose.yml`
- Running containers:
  - `qq-learning-napcat`
  - `qq-learning-sync-agent`

## Secrets And Access

### Server SSH

Do **not** guess server credentials. Read them from:

- Private runbook: [DEPLOYMENT_PRIVATE_RUNBOOK.md](E:\AAAwechatBeifen\aobidao-web\DEPLOYMENT_PRIVATE_RUNBOOK.md)
- SSH key path referenced there:
  - `E:\AAAwechatBeifen\aobidao-web\.tmp\deploy_keys\aobidao_web_hk_ed25519`

Typical login command:

```powershell
ssh -i E:\AAAwechatBeifen\aobidao-web\.tmp\deploy_keys\aobidao_web_hk_ed25519 ubuntu@124.156.187.90
```

### Server-side app secrets

Read from:

- Local source of truth: [server.env](E:\duihua\deploy\server.env)
- Remote deployed env: `/opt/qq-learning-bot/deploy/server.env`

This file contains:

- `AGENT_TOKEN`
- `MONITORED_GROUP_ID`
- `RECIPIENT_QQ`
- `BOT_QQ`
- `VOLCENGINE_*`
- `FISH_AUDIO_*`

### Cloudflare secrets

Do not hardcode from memory. Inspect/update them from `E:\duihua\worker`.

Useful commands:

```powershell
cd E:\duihua\worker
npx wrangler secret list
```

For non-interactive Codex/CLI sessions, prefer the PowerShell wrapper that injects a local API token without using Node `child_process`:

```powershell
cd E:\duihua\worker
\.\scripts\wrangler-with-token.ps1 secret list
\.\scripts\wrangler-with-token.ps1 d1 execute qq-learning-bot --remote --command "SELECT name FROM sqlite_master WHERE type='table' AND name='chat_turns';"
npm run deploy
```

There is also a passthrough npm script for arbitrary Wrangler commands:

```powershell
cd E:\duihua\worker
npm run cf:wrangler -- d1 execute qq-learning-bot --remote --command "SELECT id, status FROM summary_jobs ORDER BY id DESC LIMIT 3;"
```

Token sources supported by the wrapper:

1. `CLOUDFLARE_API_TOKEN` environment variable
2. gitignored local file: `E:\duihua\deploy\cloudflare-api-token.txt`

Starter template:

- [cloudflare-api-token.txt.example](E:\duihua\deploy\cloudflare-api-token.txt.example)

Important Worker configuration sources:

- Non-secret vars: [wrangler.jsonc](E:\duihua\worker\wrangler.jsonc)
- Server-side mirrored values: [server.env](E:\duihua\deploy\server.env)

Expected Worker secrets include at least:

- `AGENT_TOKEN`
- `MONITORED_GROUP_ID`
- `REPORT_RECIPIENT_QQ`
- `VOLCENGINE_API_KEY`
- `VOLCENGINE_MODEL`
- `TAVILY_API_KEY` (optional if web enrichment is intentionally disabled)

Verified in the current live account:

- `AGENT_TOKEN`
- `MONITORED_GROUP_ID`
- `REPORT_RECIPIENT_QQ`
- `VOLCENGINE_API_KEY`
- `VOLCENGINE_MODEL`
- `TAVILY_API_KEY`

Note:
- `VOLCENGINE_BASE_URL` is currently configured as a normal Worker var in `wrangler.jsonc`
- Current live base URL should remain `https://ark.cn-beijing.volces.com/api/coding/v3`

## Current Product Behavior

### Group ingestion and delivery

- Monitored QQ group id: stored in `server.env`
- Recipient QQ for private reports: stored in `server.env`
- Bot QQ: stored in `server.env`

### Chat commands

- `/testseed` = standard text personality
- `/testseedtaffy` = Taffy-style text personality
- `/testseedtaffyyy` = Taffy-style voice path, but this depends on Fish Audio API credit
- `@bot` in the monitored group also triggers the standard text path

### Summary schedule

- `15:00` Asia/Shanghai: summarizes `00:00-14:59`
- `23:59` Asia/Shanghai: summarizes `15:00-23:58`

### Summary content model

Reports now contain:

- Learning overview
- Top takeaways
- Discussed themes
- Deepening
- Open questions
- `supplementalAnswers`
  - unanswered but valuable questions from the group
- `proposalSuggestions`
  - half-formed ideas, drafts, requests for structure or advice
- Term explanations
- Web enrichment:
  - related resources
  - latest background
  - extended reading

## Local Verification Commands

### Worker

```powershell
cd E:\duihua\worker
npm test
npm run typecheck
```

### Server

```powershell
cd E:\duihua\server
npm test
npm run typecheck
npm run build
```

## Deploying Worker Changes

From:

- `E:\duihua\worker`

Run:

```powershell
npx wrangler deploy
```

After deploy, verify:

- Worker URL is reachable
- D1 queries still work
- Summary job routes respond as expected

Helpful D1 checks:

```powershell
npx wrangler d1 execute qq-learning-bot --remote --command "SELECT id, status, updated_at FROM summary_jobs ORDER BY id DESC LIMIT 5;"
npx wrangler d1 execute qq-learning-bot --remote --command "SELECT id, summary_job_id, status, delivered_at FROM delivery_tasks ORDER BY id DESC LIMIT 5;"
```

Before deploying, also confirm the realtime chat history table exists:

```powershell
npx wrangler d1 execute qq-learning-bot --remote --command "SELECT name FROM sqlite_master WHERE type='table' AND name='chat_turns';"
```

Expected result:

```text
chat_turns
```

## Deploying Server Changes

### 1. Build and package locally

The usual pattern in this project is:

```powershell
cd E:\duihua
tar -czf .tmp\qq-learning-server.tar.gz -C E:\duihua server
tar -czf .tmp\qq-learning-deploy.tar.gz -C E:\duihua deploy
```

### 2. Copy to server

```powershell
scp -i E:\AAAwechatBeifen\aobidao-web\.tmp\deploy_keys\aobidao_web_hk_ed25519 E:\duihua\.tmp\qq-learning-server.tar.gz E:\duihua\.tmp\qq-learning-deploy.tar.gz ubuntu@124.156.187.90:/tmp/
```

### 3. Extract and rebuild sync-agent

```powershell
ssh -i E:\AAAwechatBeifen\aobidao-web\.tmp\deploy_keys\aobidao_web_hk_ed25519 ubuntu@124.156.187.90 "set -e; tar -xzf /tmp/qq-learning-server.tar.gz -C /opt/qq-learning-bot; tar -xzf /tmp/qq-learning-deploy.tar.gz -C /opt/qq-learning-bot; cd /opt/qq-learning-bot/deploy; docker compose up -d --build sync-agent"
```

### 4. Verify sync-agent

```powershell
ssh -i E:\AAAwechatBeifen\aobidao-web\.tmp\deploy_keys\aobidao_web_hk_ed25519 ubuntu@124.156.187.90 "docker compose -f /opt/qq-learning-bot/deploy/docker-compose.yml ps"
ssh -i E:\AAAwechatBeifen\aobidao-web\.tmp\deploy_keys\aobidao_web_hk_ed25519 ubuntu@124.156.187.90 "docker logs --tail 100 qq-learning-sync-agent"
```

Healthy startup log usually includes:

```text
sync-agent listening on 3100
```

## Backfilling A Missing Summary

The server container includes a helper script:

- `/app/scripts/backfill-summary.mjs`

Use this from the server:

```powershell
ssh -i E:\AAAwechatBeifen\aobidao-web\.tmp\deploy_keys\aobidao_web_hk_ed25519 ubuntu@124.156.187.90 "docker exec qq-learning-sync-agent node scripts/backfill-summary.mjs 2026-04-23T23:59:00+08:00 night"
```

General form:

```text
node scripts/backfill-summary.mjs <ISO timestamp> <afternoon|night>
```

Examples:

- `2026-04-24T15:00:00+08:00 afternoon`
- `2026-04-24T23:59:00+08:00 night`

## Checking Whether A Report Was Delivered

From `E:\duihua\worker`:

```powershell
npx wrangler d1 execute qq-learning-bot --remote --command "SELECT id, summary_job_id, status, attempt_count, delivered_at, last_error FROM delivery_tasks ORDER BY id DESC LIMIT 5;"
```

If a task is still `pending`, wait for the next `sync-agent` poll cycle or inspect server logs:

```powershell
ssh -i E:\AAAwechatBeifen\aobidao-web\.tmp\deploy_keys\aobidao_web_hk_ed25519 ubuntu@124.156.187.90 "docker logs --tail 120 qq-learning-sync-agent"
```

## Known Operational Notes

1. Do not move long-running summary generation back to Worker.
   - The Volcengine coding endpoint is too slow for Worker-side summary execution.
   - Chat commands are fine on Worker, but daily summaries must stay on the server.

2. The coding endpoint is intentionally:

```text
https://ark.cn-beijing.volces.com/api/coding/v3
```

Do not switch it back to `/api/v3` because that was explicitly called out as billable in a different way by the user.

3. Fish Audio voice generation depends on API credit.
   - Voice command code exists.
   - If Fish API credit is zero, voice synthesis fails even if the key itself is valid.

4. The QQ bot should remain isolated from the existing `aobihelper` deployment.
   - Separate directory
   - Separate compose stack
   - No reuse of that site’s Nginx or systemd units

## Recommended First Checks For A New AI Session

1. Read this file.
2. Read [2026-04-23-qq-learning-bot-design.md](E:\duihua\docs\superpowers\specs\2026-04-23-qq-learning-bot-design.md).
3. Read [server.env](E:\duihua\deploy\server.env) only if secrets are actually needed.
4. Run local verification:

```powershell
cd E:\duihua\worker
npm test
npm run typecheck

cd E:\duihua\server
npm test
npm run typecheck
```

5. Only then deploy or backfill.
6. Before deploying, run:

```powershell
cd E:\duihua\worker
npx wrangler secret list
npx wrangler d1 execute qq-learning-bot --remote --command "SELECT name FROM sqlite_master WHERE type='table' AND name='chat_turns';"
```
