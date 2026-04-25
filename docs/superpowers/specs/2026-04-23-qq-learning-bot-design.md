# QQ Learning Bot Design

## Goal

Build a knowledge-focused QQ group summarization system that listens to one specified QQ group through NapCatQQ, stores messages in Cloudflare D1, generates two daily summaries at 15:00 and 23:59 Asia/Shanghai, creates a PDF report, and sends the result to a specified QQ account as a private message with text first and PDF second.

## Scope

This first version supports:

- One monitored QQ group
- One QQ recipient
- Knowledge-heavy discussions only
- Low-value chat compressed to a brief note
- Two summary windows per day:
  - 00:00-14:59
  - 15:00-23:58
- Term and trend explanations appended to the end of the PDF

This first version does not attempt:

- Multiple groups
- Media OCR/transcription
- Full public web UI
- Reverse inbound calls from Cloudflare to the server

## Architecture

The system is split into two independent runtime zones:

1. Ubuntu server runtime
   - Runs NapCatQQ
   - Runs a lightweight sync agent
   - Keeps QQ login state and performs message sending
2. Cloudflare runtime
   - Runs a Worker with scheduled jobs
   - Stores data in D1
   - Generates summaries and PDF-ready HTML
   - Manages delivery tasks

This split keeps QQ-specific client state off Cloudflare while leaving storage, scheduling, and summarization in a managed serverless environment.

## Components

### 1. NapCatQQ

Responsibility:

- Log into the designated QQ account
- Receive group messages from the monitored group
- Send private text and file messages to the recipient QQ

Runtime:

- Runs in an isolated Docker container on the existing Ubuntu server
- Uses its own directory, ports, and compose stack
- Must not reuse or modify the existing aobihelper services

### 2. Sync Agent

Responsibility:

- Normalize incoming NapCat message events
- Upload eligible messages to Cloudflare Worker
- Poll Cloudflare for pending delivery tasks
- Download PDFs when needed
- Send text first, then file via NapCat
- Report delivery results back to Cloudflare

Runtime:

- Runs on the Ubuntu server in its own container
- Communicates outbound only with Cloudflare
- Communicates locally with NapCat

### 3. Cloudflare Worker

Responsibility:

- Authenticate sync-agent requests
- Deduplicate and store incoming messages
- Trigger daily summary jobs on schedule
- Build the text summary and deepened analysis
- Extract terms and trendy concepts for explanation
- Generate report HTML and PDF
- Create and track delivery tasks

### 4. D1 Database

Responsibility:

- Persist source messages
- Track summary jobs
- Track delivery tasks and retries
- Store system configuration and monitored group metadata

## Data Model

### `monitored_groups`

- `id`
- `platform_group_id`
- `group_name`
- `enabled`
- `created_at`
- `updated_at`

### `raw_messages`

- `id`
- `group_id`
- `platform_message_id`
- `sender_id`
- `sender_name`
- `content_text`
- `raw_json`
- `sent_at`
- `created_at`

Unique index:

- `(group_id, platform_message_id)`

### `summary_jobs`

- `id`
- `job_type` (`afternoon`, `night`)
- `window_start`
- `window_end`
- `status`
- `summary_text`
- `deepening_text`
- `chat_digest_text`
- `term_explanations_json`
- `report_html`
- `pdf_status`
- `pdf_storage_key`
- `error_message`
- `created_at`
- `updated_at`

Unique index:

- `(job_type, window_start, window_end)`

### `delivery_tasks`

- `id`
- `summary_job_id`
- `recipient_qq`
- `text_payload`
- `pdf_storage_key`
- `status`
- `attempt_count`
- `last_error`
- `last_attempted_at`
- `delivered_at`
- `created_at`
- `updated_at`

### `system_config`

- `config_key`
- `config_value`
- `updated_at`

## Time Windows

All summary logic uses `Asia/Shanghai`.

### Afternoon job

- Trigger time: 15:00 Asia/Shanghai
- Coverage: 00:00-14:59 of the same day

### Night job

- Trigger time: 23:59 Asia/Shanghai
- Coverage: 15:00-23:58 of the same day

Cloudflare Cron triggers will be configured in UTC:

- `0 7 * * *`
- `59 15 * * *`

## Message Selection Rules

The monitored group is knowledge-focused, so summaries should bias heavily toward learning value.

Ranking rules:

- High priority:
  - Explanations
  - Arguments with substance
  - Novel concepts
  - Technical terms
  - Resource recommendations
  - Structured insights
- Low priority:
  - Greetings
  - Reactions without content
  - Repeated jokes
  - Logistics-only small talk

Chatty content should be compressed into a short note such as:

`This window also included a small amount of light social chat, omitted from the detailed report.`

## Report Structure

### Private text message

The private message sent first should be concise and mobile-friendly:

- Top 3 learning takeaways
- 1-2 open questions worth continued thought
- One sentence stating that the PDF includes detailed explanations of new terms and trendy concepts

### PDF

The PDF should contain:

1. Title and time window
2. Learning overview
3. Core viewpoints by theme
4. Deepened explanation and interpretation
5. Open questions worth further discussion
6. Supplemental answers for high-value questions that were asked in the group but not fully answered
7. Proposal suggestions for half-formed ideas, requests for feedback, and early drafts seeking structure
8. Appendix of trendy viewpoints and term explanations

The supplemental-answer section should:

- Quote or restate the original question
- Provide a concise, practical answer that adds value beyond the chat log

The proposal-suggestion section should:

- Restate the half-formed idea or draft direction
- Explain the likely challenge or blocker
- Offer a more executable recommendation
- End with a short list of concrete next steps

The appendix entry format should include:

- Term or viewpoint
- One-sentence definition
- Meaning in this group’s discussion context
- Why it matters now
- Difference from similar concepts
- Simple example

## Delivery Flow

1. NapCat receives group messages
2. Sync-agent filters for the configured group
3. Sync-agent sends messages to Worker
4. Worker writes deduplicated rows to D1
5. Scheduled Worker creates a summary job
6. Worker generates text summary, deepening analysis, and PDF output
7. Worker creates a delivery task
8. Sync-agent polls for pending delivery tasks
9. Sync-agent sends private text message first
10. Sync-agent downloads the PDF if necessary
11. Sync-agent sends the PDF file
12. Sync-agent reports delivery success or failure

## Security

- Cloudflare Worker endpoints used by the sync-agent require a shared secret token header
- The Volcengine API key must be stored as a Worker secret, never in source control
- QQ login state stays on the Ubuntu server only
- Server deployment must use isolated containers and isolated directories
- No changes to the existing aobihelper Nginx, systemd, or public domain setup

## Error Handling

- Message ingestion uses idempotent inserts to avoid duplicates
- Summary jobs are uniquely keyed by time window to prevent double generation
- Delivery tasks retain retry count and last error
- If text send succeeds and PDF send fails, the task remains failed-with-partial-status and can be retried
- Manual replay should be possible by re-running summary generation for a window

## Deployment Boundaries

All new server assets should live under a dedicated directory such as:

- `/opt/qq-learning-bot`

The runtime should be deployed independently from the existing application stack. It must not:

- Reuse the current application’s containers
- Reuse the current Nginx vhost
- Reuse the current systemd units
- Reuse the current public domain

## Remaining Human Inputs

Implementation can proceed now, but final production activation still requires:

- The final NapCat login QQ account
- First interactive QQ login confirmation
- Final confirmation that QQ `1572402422` should remain the recipient account
