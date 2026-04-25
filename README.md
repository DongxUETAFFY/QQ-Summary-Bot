# QQ Learning Bot

This project builds a QQ knowledge-summary pipeline:

- NapCatQQ receives messages from one designated QQ group
- A server-side sync-agent forwards messages to Cloudflare Worker
- Cloudflare Worker stores source messages in D1
- Two daily summary jobs run at 15:00 and 23:59 Asia/Shanghai
- The system generates a text digest and a PDF report
- The sync-agent sends the text first and the PDF second through QQ private chat

## Layout

- `worker/`: Cloudflare Worker, D1 schema, tests
- `server/`: sync-agent that bridges NapCat and Cloudflare
- `deploy/`: isolated deployment assets for the Ubuntu server
- `docs/`: approved design and implementation plan

## Worker setup

1. Create a D1 database.
2. Replace `REPLACE_D1_DATABASE_ID` in `worker/wrangler.jsonc`.
3. Apply the schema:

```bash
cd worker
npm install
npx wrangler d1 execute qq-learning-bot --local --file=schema/001_initial.sql
```

4. Set secrets:

```bash
npx wrangler secret put AGENT_TOKEN
npx wrangler secret put VOLCENGINE_API_KEY
npx wrangler secret put VOLCENGINE_MODEL
npx wrangler secret put VOLCENGINE_CHAT_MODEL
npx wrangler secret put REPORT_RECIPIENT_QQ
npx wrangler secret put MONITORED_GROUP_ID
```

`VOLCENGINE_CHAT_MODEL` is optional. Set it to a faster chat model to keep real-time group replies separate from heavier summary generation.

5. Deploy:

```bash
npx wrangler deploy
```

Current default Volcengine OpenAI-compatible base URL:

```text
https://ark.cn-beijing.volces.com/api/coding/v3
```

Current default model:

```text
doubao-seed-2-0-pro-260215
```

## Server setup

Recommended target directory:

```bash
/opt/qq-learning-bot
```

This deployment is intentionally isolated from the existing `aobihelper` services.

## Manual steps still required

1. Provide the final NapCat login QQ account.
2. Log into NapCat interactively on the server the first time.
3. Provide the Volcengine Ark model endpoint ID if it differs from the planned default.
