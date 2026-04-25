# QQ Learning Bot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a NapCatQQ + Cloudflare Worker + D1 system that ingests one QQ group’s messages, generates two daily knowledge-focused summaries, creates PDFs, and delivers them by QQ private message.

**Architecture:** A server-side sync agent handles QQ connectivity through NapCatQQ and talks outbound to a Cloudflare Worker. The Worker stores messages in D1, runs scheduled summary jobs, generates reports, and exposes delivery tasks that the sync agent executes.

**Tech Stack:** TypeScript, Cloudflare Workers, D1, Vitest, Docker Compose, Node.js

**Extension:** Daily reports should not only summarize discussed conclusions, but also add a dedicated "supplemental answers" section for high-value unresolved questions and a "proposal suggestions" section for half-formed ideas that need structure or implementation advice.

---

## File Structure

- Create: `worker/package.json`
- Create: `worker/tsconfig.json`
- Create: `worker/vitest.config.ts`
- Create: `worker/wrangler.jsonc`
- Create: `worker/src/index.ts`
- Create: `worker/src/config.ts`
- Create: `worker/src/routes/ingest.ts`
- Create: `worker/src/routes/deliveries.ts`
- Create: `worker/src/routes/manual.ts`
- Create: `worker/src/lib/auth.ts`
- Create: `worker/src/lib/time-window.ts`
- Create: `worker/src/lib/db.ts`
- Create: `worker/src/lib/summary.ts`
- Create: `worker/src/lib/report.ts`
- Create: `worker/src/lib/pdf.ts`
- Create: `worker/src/lib/volcengine.ts`
- Create: `worker/src/types.ts`
- Create: `worker/schema/001_initial.sql`
- Create: `worker/test/time-window.test.ts`
- Create: `worker/test/summary-prompt.test.ts`
- Create: `worker/test/ingest-route.test.ts`
- Create: `worker/test/delivery-route.test.ts`
- Create: `server/package.json`
- Create: `server/tsconfig.json`
- Create: `server/src/config.ts`
- Create: `server/src/index.ts`
- Create: `server/src/napcat-client.ts`
- Create: `server/src/cloudflare-client.ts`
- Create: `server/src/message-forwarder.ts`
- Create: `server/src/delivery-worker.ts`
- Create: `server/src/types.ts`
- Create: `server/test/message-forwarder.test.ts`
- Create: `deploy/docker-compose.yml`
- Create: `deploy/server.Dockerfile`
- Create: `deploy/worker.env.example`
- Create: `deploy/server.env.example`
- Create: `README.md`

## Task 1: Scaffold the Worker project

**Files:**
- Create: `worker/package.json`
- Create: `worker/tsconfig.json`
- Create: `worker/vitest.config.ts`
- Create: `worker/wrangler.jsonc`

- [ ] Step 1: Create the Worker package manifest
- [ ] Step 2: Create the TypeScript config
- [ ] Step 3: Create the Vitest config
- [ ] Step 4: Create the Wrangler config with D1 binding and UTC cron triggers

## Task 2: Define the D1 schema

**Files:**
- Create: `worker/schema/001_initial.sql`

- [ ] Step 1: Write the schema for monitored groups, raw messages, summary jobs, delivery tasks, and system config
- [ ] Step 2: Add indexes for idempotent ingestion and unique summary windows

## Task 3: Implement time-window calculation with TDD

**Files:**
- Create: `worker/test/time-window.test.ts`
- Create: `worker/src/lib/time-window.ts`

- [ ] Step 1: Write failing tests for afternoon and night windows in Asia/Shanghai
- [ ] Step 2: Run the tests and confirm they fail
- [ ] Step 3: Implement the minimal window calculation logic
- [ ] Step 4: Run the tests and confirm they pass

## Task 4: Implement authenticated message ingestion with TDD

**Files:**
- Create: `worker/test/ingest-route.test.ts`
- Create: `worker/src/routes/ingest.ts`
- Create: `worker/src/lib/auth.ts`
- Create: `worker/src/lib/db.ts`
- Create: `worker/src/types.ts`

- [ ] Step 1: Write failing tests for token auth, required fields, and deduplicated insert behavior
- [ ] Step 2: Run the tests and confirm they fail
- [ ] Step 3: Implement the minimal auth and ingestion route
- [ ] Step 4: Run the tests and confirm they pass

## Task 5: Implement Volcengine-compatible summarization client with TDD

**Files:**
- Create: `worker/test/summary-prompt.test.ts`
- Create: `worker/src/lib/volcengine.ts`
- Create: `worker/src/lib/summary.ts`
- Create: `worker/src/config.ts`

- [ ] Step 1: Write failing tests for prompt construction and term-explanation appendix requirements
- [ ] Step 2: Run the tests and confirm they fail
- [ ] Step 3: Implement the minimal Volcengine-compatible API client and summary formatter
- [ ] Step 4: Run the tests and confirm they pass

## Task 6: Implement report HTML and PDF generation

**Files:**
- Create: `worker/src/lib/report.ts`
- Create: `worker/src/lib/pdf.ts`

- [ ] Step 1: Render the approved learning-report HTML layout
- [ ] Step 2: Implement PDF generation abstraction with a clear fallback path if browser rendering is unavailable
- [ ] Step 3: Persist PDF metadata into summary jobs and delivery tasks

## Task 7: Implement scheduled summary execution

**Files:**
- Modify: `worker/src/index.ts`
- Create: `worker/src/routes/manual.ts`

- [ ] Step 1: Add the scheduled handler for the two cron windows
- [ ] Step 2: Add a manual run endpoint for replay and debugging
- [ ] Step 3: Ensure summary jobs are idempotent per window

## Task 8: Implement delivery task APIs with TDD

**Files:**
- Create: `worker/test/delivery-route.test.ts`
- Create: `worker/src/routes/deliveries.ts`

- [ ] Step 1: Write failing tests for fetching pending deliveries and reporting results
- [ ] Step 2: Run the tests and confirm they fail
- [ ] Step 3: Implement the minimal delivery polling and result-reporting routes
- [ ] Step 4: Run the tests and confirm they pass

## Task 9: Scaffold the server sync-agent project

**Files:**
- Create: `server/package.json`
- Create: `server/tsconfig.json`
- Create: `server/src/config.ts`
- Create: `server/src/types.ts`
- Create: `server/src/index.ts`

- [ ] Step 1: Create the Node package and TypeScript config
- [ ] Step 2: Add config loading for Cloudflare endpoints, agent token, NapCat endpoint, and monitored IDs
- [ ] Step 3: Create the process entrypoint

## Task 10: Implement message forwarding with TDD

**Files:**
- Create: `server/test/message-forwarder.test.ts`
- Create: `server/src/message-forwarder.ts`
- Create: `server/src/cloudflare-client.ts`

- [ ] Step 1: Write failing tests for group filtering and Cloudflare payload shape
- [ ] Step 2: Run the tests and confirm they fail
- [ ] Step 3: Implement the minimal forwarder
- [ ] Step 4: Run the tests and confirm they pass

## Task 11: Implement NapCat delivery execution

**Files:**
- Create: `server/src/napcat-client.ts`
- Create: `server/src/delivery-worker.ts`

- [ ] Step 1: Implement NapCat text send and file send client methods
- [ ] Step 2: Implement delivery polling loop
- [ ] Step 3: Ensure text sends before PDF and result status is reported back

## Task 12: Add isolated server deployment assets

**Files:**
- Create: `deploy/docker-compose.yml`
- Create: `deploy/server.Dockerfile`
- Create: `deploy/worker.env.example`
- Create: `deploy/server.env.example`

- [ ] Step 1: Define isolated containers for NapCat and sync-agent
- [ ] Step 2: Keep all mounts and env isolated from existing aobihelper services
- [ ] Step 3: Document the intended target directory such as `/opt/qq-learning-bot`

## Task 13: Document local setup and production rollout

**Files:**
- Create: `README.md`

- [ ] Step 1: Document required secrets and environment variables
- [ ] Step 2: Document D1 migration and Worker deployment
- [ ] Step 3: Document server-side compose startup
- [ ] Step 4: Document the remaining manual NapCat login step for tomorrow
