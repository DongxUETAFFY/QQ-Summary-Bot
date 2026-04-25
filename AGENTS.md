# Repository Guidelines

## Project Structure & Module Organization

This QQ knowledge-summary pipeline is split into two TypeScript services:

- `worker/`: Cloudflare Worker API, scheduled jobs, D1 schema, and route/library tests. Routes live in `worker/src/routes/`; shared auth, DB, summary, PDF, and model logic lives in `worker/src/lib/`.
- `worker/schema/`: D1 migrations, named with numeric prefixes such as `001_initial.sql`.
- `server/`: Node sync-agent for NapCatQQ forwarding, Cloudflare delivery polling, and TTS. Source is in `server/src/`; tests are in `server/test/`.
- `deploy/`: Docker files and environment examples.
- `docs/`: design specs and implementation plans.

Do not edit generated directories such as `node_modules/`, `server/dist/`, `.tmp/`, or `.npm-cache-*` unless required.

## Build, Test, and Development Commands

Run from the service directory being changed:

- `cd worker && npm test`: run Worker Vitest tests.
- `cd worker && npm run typecheck`: strict TypeScript check.
- `cd worker && npm run dev`: start local Wrangler development.
- `cd worker && npm run deploy`: deploy Worker.
- `cd server && npm test`: run server Vitest tests.
- `cd server && npm run typecheck`: strict TypeScript check.
- `cd server && npm run build`: compile into `server/dist/`.
- `cd server && npm start`: run the compiled sync-agent.

## Coding Style & Naming Conventions

Use TypeScript ES modules and strict typing. Match existing style: two-space indentation, double quotes, semicolons, `camelCase` for functions and variables, `PascalCase` for classes and types, and kebab-case filenames such as `summary-runner.ts`. Keep route files thin and move shared behavior into `src/lib/` or focused server modules.

## Testing Guidelines

Tests use Vitest and live under each service's `test/` directory. Name files after the unit or route under test, ending in `.test.ts` such as `ingest-route.test.ts`. Add or update tests when changing routing, time windows, summaries, delivery, auth, config parsing, or external clients. Run `npm test` and `npm run typecheck` for the affected service.

## Commit & Pull Request Guidelines

This checkout does not include Git history, so no existing convention can be verified. Use short, imperative commit subjects; prefixes such as `feat:`, `fix:`, `test:`, and `docs:` are preferred. Pull requests should describe behavior changes, list verification commands, mention schema or environment changes, and include sample payloads for API/report output changes.

## Security & Configuration Tips

Never commit real secrets. Use `deploy/worker.env.example` and `deploy/server.env.example` as templates, and keep real files such as `deploy/server.env` local. Manage Worker secrets through Wrangler, for example `npx wrangler secret put AGENT_TOKEN`.
