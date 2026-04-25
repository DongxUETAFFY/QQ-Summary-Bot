# QQ Learning Bot Operations Guide

## Purpose

This document is a short production operations guide for the QQ learning bot in `E:\duihua`.

It is focused on:

- fast diagnosis when the bot appears broken
- the real failure modes seen in production
- the minimum commands to check each layer
- repair actions that do not cause extra damage

It is intentionally shorter than a full runbook.

## System Shape

There are four main moving parts:

1. `NapCat`
   - keeps QQ login state
   - receives group messages
   - sends group and private QQ messages

2. `sync-agent`
   - receives NapCat webhooks
   - forwards raw messages to Cloudflare
   - calls Worker chat APIs
   - polls pending delivery tasks
   - generates long summaries on the server
   - asks NapCat to send messages and files

3. `Cloudflare Worker`
   - stores messages in D1
   - serves chat and summary APIs
   - builds report HTML/PDF
   - creates delivery tasks

4. `D1`
   - stores source messages, chat turns, summary jobs, and delivery tasks

## Important Rule

Do not restart `NapCat` unless you explicitly want to force a new QR login flow.

Why:

- restarting `NapCat` can drop the QQ login session
- the bot may fall back to QR login
- once that happens, group replies and private deliveries stop even if Worker and `sync-agent` are healthy

When debugging, prefer:

- reading logs
- checking HTTP endpoints
- replaying a known event

Do not use restart as a first step.

## Fast Triage

When something looks broken, first classify the symptom.

### A. Group messages are still being collected, but `@bot` or `/testseed` does not reply

Most likely causes:

- `NapCat` is not logged in
- `NapCat` HTTP API on port `3001` is not available
- `sync-agent` is running but cannot send replies back to `NapCat`
- Worker chat request is timing out or failing

### B. Group replies do not work and reports also stop arriving

Most likely causes:

- `NapCat` login state is gone
- `sync-agent` crashed
- `sync-agent` is alive but delivery or summary logic is stuck

### C. Reports stop arriving, but group chat replies still work

Most likely causes:

- summary generation failed
- summary job timed out
- delivery task was not created
- delivery task was created but not delivered

## Server Access

Read SSH details from:

- [DEPLOYMENT_PRIVATE_RUNBOOK.md](E:\AAAwechatBeifen\aobidao-web\DEPLOYMENT_PRIVATE_RUNBOOK.md)

Usual SSH command:

```powershell
ssh -i E:\AAAwechatBeifen\aobidao-web\.tmp\deploy_keys\aobidao_web_hk_ed25519 ubuntu@124.156.187.90
```

Compose stack:

- `/opt/qq-learning-bot/deploy/docker-compose.yml`

Containers:

- `qq-learning-napcat`
- `qq-learning-sync-agent`

## Minimum Checks

### 1. Check container status

```bash
docker compose -f /opt/qq-learning-bot/deploy/docker-compose.yml ps
```

Expected:

- both `qq-learning-napcat` and `qq-learning-sync-agent` are `Up`

### 2. Check whether `NapCat` is logged in

```bash
curl -sS -X POST http://127.0.0.1:3001/get_login_info -H 'Content-Type: application/json' -d '{}'
```

Healthy result:

- JSON with bot QQ info, for example `{"status":"ok","retcode":0,...}`

Unhealthy result:

- empty reply
- connection refused
- no response because `NapCat` is still waiting for QR login

### 3. Check `NapCat` logs

```bash
docker logs --tail 120 qq-learning-napcat
```

Signs of healthy state:

- `HTTP服务: 0.0.0.0:3001, : 已启动`
- `HTTP上报服务: http://sync-agent:3100/napcat/events, : 已启动`
- live `接收 <- 群聊`
- successful `发送 -> 群聊` or private send logs

Signs of broken state:

- `请扫描下面的二维码，然后在手Q上授权登录`
- `Login Error, ErrType: 1 ErrCode: 3`

Interpretation:

- QR prompt means the bot is not logged in
- `ErrCode: 3` usually means the scan/authorization flow did not complete successfully

### 4. Check `sync-agent` logs

```bash
docker logs --since 5m qq-learning-sync-agent
```

Healthy result:

- startup line like `sync-agent listening on 3100`
- no repeated fatal stack traces

Important errors:

- `ECONNREFUSED 172.18.0.2:3001`
  - `sync-agent` cannot call `NapCat` HTTP API
  - chat replies and fallback replies cannot be sent
- JSON parse errors around schedule state
  - see the `summary-runner` state-file issue below

### 5. Check recent chat generation in D1

Run from `E:\duihua\worker`:

```powershell
npm run cf:wrangler -- d1 execute qq-learning-bot --remote --command "SELECT id, user_prompt, assistant_reply, created_at FROM chat_turns ORDER BY id DESC LIMIT 5;"
```

Interpretation:

- if new rows appear, Worker chat generation is working
- if group still does not see replies, the remaining problem is usually on the `sync-agent -> NapCat` send path

### 6. Check summary jobs and deliveries

```powershell
npm run cf:wrangler -- d1 execute qq-learning-bot --remote --command "SELECT id, job_type, window_start, window_end, status, error_message, updated_at FROM summary_jobs ORDER BY id DESC LIMIT 10;"
```

```powershell
npm run cf:wrangler -- d1 execute qq-learning-bot --remote --command "SELECT id, summary_job_id, recipient_qq, status, attempt_count, last_error, delivered_at, updated_at FROM delivery_tasks ORDER BY id DESC LIMIT 10;"
```

Interpretation:

- `summary_jobs.status = failed` means summary generation failed
- `summary_jobs.status = processing` for too long means it may be stuck or timed out
- missing `delivery_tasks` means summary completion did not create a delivery
- `delivery_tasks.status != delivered` means sending failed or is still pending

## Known Real Failure Modes

### 1. `summary-runner` state file corruption crashes `sync-agent`

Observed problem:

- local state file `summary-schedule-state.json` became invalid JSON
- `JSON.parse(...)` failed during startup
- `sync-agent` crashed

Symptoms:

- reports stop running
- polling and event handling may stop
- container may restart repeatedly

Current fix:

- `server/src/summary-runner.ts` now tolerates corrupt/BOM-damaged state files
- invalid state is ignored instead of crashing the process

What to check:

```bash
docker logs --tail 120 qq-learning-sync-agent
```

### 2. Worker plain-text chat timeout

Observed problem:

- plain-text chat requests to Volcengine became slower
- Worker-side timeout for chat was too short
- `/api/internal/chat-command` aborted before response generation finished

Symptoms:

- group messages keep being ingested
- `@bot` and `/testseed` appear totally silent
- no new `chat_turns`

Current fix:

- Worker chat timeout was increased for plain-text chat
- chat path was verified again

What to check:

- Worker health by replaying a known event or calling the chat endpoint
- `chat_turns` for recent rows

### 3. `NapCat` login lost

Observed problem:

- `NapCat` dropped back into QR login mode
- `NapCat` was alive, but not actually logged in

Symptoms:

- `curl ... /get_login_info` does not return healthy JSON
- logs contain QR login prompt
- no group replies, no QQ sends

Current fix:

- none permanent; this is an operational state issue
- requires successful QR scan and phone-side authorization

Important note:

- restarting `NapCat` is enough to throw it back into this state

### 4. `sync-agent` cannot reach `NapCat` on `3001`

Observed problem:

- `sync-agent` logs show `ECONNREFUSED 172.18.0.2:3001`

Symptoms:

- Worker may generate a correct answer
- `chat_turns` may still be written
- but nothing appears in the QQ group

Current fix:

- persistent OneBot HTTP config was written under server-side `NapCat` config
- after successful login, `3001` comes back and replies work again

### 5. Long summary generation was too slow for Worker

Observed problem:

- long summaries on the coding endpoint exceeded the practical Worker execution window
- jobs stalled or timed out

Symptoms:

- reports missing even though chat sometimes still worked
- jobs stuck at `processing` or marked failed after timeout

Current fix:

- long-running summary generation was moved to the server-side `sync-agent`
- Worker still stores jobs and delivery records

### 6. Duplicate delivery task risk

Observed problem:

- summary completion could be retried
- repeated completion could attempt to create another delivery task

Current fix:

- `delivery_tasks(summary_job_id, recipient_qq)` now has a unique index on live D1
- Worker write path uses `INSERT OR IGNORE`

## Current Chat Fallback Behavior

If chat generation fails after command recognition:

- the system now tries to send a visible fallback message to the group:
  - `我现在有点忙，请稍后再试`

Important limitation:

- this fallback still depends on `NapCat` being online and reachable on `3001`
- if `NapCat` is down or not logged in, even the fallback cannot be sent

## Safe Repair Order

If chat looks broken, use this order:

1. Check `NapCat` login with `get_login_info`
2. Check `NapCat` logs
3. Check `sync-agent` logs
4. Check latest `chat_turns`
5. Only then consider replaying a known event
6. Restart containers only if you know exactly why you are doing it

If reports look broken, use this order:

1. Check latest `summary_jobs`
2. Check latest `delivery_tasks`
3. Check `sync-agent` logs
4. Check whether the monitored group is still ingesting raw messages
5. Backfill a missing summary only after identifying whether generation or delivery failed

## Safe Replay Pattern

If you need to confirm a real chat reply path, prefer replaying a known real event instead of guessing.

Example pattern:

1. identify a known `raw_messages` row for a `/testseed` or `@bot` command
2. replay it through `qq-learning-sync-agent`
3. check:
   - `STATUS=200`
   - recent `chat_turns`
   - `NapCat` logs for `发送 -> 群聊`

This is safer than restarting services and gives a clearer signal.

## What Not To Do

- Do not restart `NapCat` just to “see if it helps”
- Do not assume “no reply” means the same root cause every time
- Do not treat old logs as current truth; always check fresh timestamps
- Do not debug only from QQ symptoms; always check D1 and server logs too

## Recovery Confirmation Checklist

The system is truly recovered only when all of the following are true:

- `docker compose ps` shows both containers `Up`
- `get_login_info` returns bot QQ JSON
- `NapCat` logs show message receive activity
- `chat_turns` receives fresh rows for new commands
- `NapCat` logs show `发送 -> 群聊` for chat replies
- latest scheduled report reaches `delivery_tasks.status = delivered`

If one of these is missing, the system is only partially recovered.
