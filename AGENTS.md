# PinVet — Agent Guide

PinVet (`npx pinvet`) is a zero-browser, deterministic CLI-first local-business auditor, outreach prep, and AI prompt generator (TypeScript, ESM, Node >= 20, pnpm, Vitest).

## Architecture
- `src/cli.ts`: Entrypoint (`pinvet` wizard, `scan`, `init`, `profile`).
- `src/config/`, `src/ui/`, `src/wizard/`: Config/profile Zod schemas, thematic ASCII/color terminal UI (`NO_COLOR`-safe), progressive `y/N` interactive wizard.
- `src/inputs/`: URL normalization + SSRF guard, CSV/TXT loader, optional Google Places API (New) client.
- `src/audit/`: HTTP/TLS/HTML transport, homepage + max-1 `/contact` extractor, 6 core + niche checks, concurrency runner.
- `src/scoring/` & `src/schedule/`: Explainable 3-dimension ranking (`technicalOpportunity`, `criteriaFit`, `publicSignals`) + contact windows (`date-holidays`).
- `src/outreach/` & `src/prompts/`: Grounded `ro`/`en` outreach drafts (deterministic + opt-in BYOK LLM) & structured AI build prompts.
- `src/reporters/`: Terminal table, JSON (`schemaVersion: 1`), RFC 4180 CSV, single-file interactive HTML.

## Commands
- Install: `pnpm install`
- Typecheck: `pnpm typecheck`
- Test: `pnpm test`
- Build: `pnpm build`
- Verify all: `pnpm typecheck && pnpm build && pnpm test`

## Conventions & Safety
- Keep v0.1 zero-browser and deterministic by default; never auto-send messages or call external LLMs without explicit opt-in.
- Never fabricate missing contact data, hours, or user credentials; record per-field provenance and mark estimates clearly.
- Never log or serialize API keys (`GOOGLE_PLACES_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`); send minimal `X-Goog-FieldMask` to Places API.
- Reject non-`http(s)` schemes and block private/loopback IPs by default (unless `--allow-private`).
- Cap fetched HTML at 2 MB, redirects at 5 hops, max 1 same-origin `/contact` fetch, and enforce per-site timeouts.
- Escape all scraped/user strings in HTML reports (`textContent` / `\u003c` in embedded JSON) for XSS safety; neutralize CSV formula prefixes.
- Tests must never hit external networks; use local `node:http` fixture servers or mocked `fetch`.
- Execute one ticket at a time and run full verification before reporting done.
