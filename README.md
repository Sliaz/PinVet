<div align="center">

# PinVet

### Zero-browser, deterministic CLI-first local-business web auditor, outreach prep & AI build-prompt generator.

[![npm version](https://img.shields.io/npm/v/pinvet?color=22d3ee&logo=npm)](https://www.npmjs.com/package/pinvet)
[![Node >=20](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-22d3ee.svg)](./LICENSE)
[![Zero Browser](https://img.shields.io/badge/engine-zero--browser%20deterministic-10b981.svg)](#deterministic-audit-engine)

**Find local businesses with real web gaps. Audit deterministically in seconds. Rank transparently. Draft grounded human outreach — without ever auto-sending a single message.**

[Quickstart](#-quickstart) • [Screenshots](#-screenshots) • [Features](#-key-features) • [Scoring Model](#-explainable-3-dimension-ranking) • [Security & Privacy](#-security-privacy--ethics) • [CLI Reference](#-cli-reference)

</div>

---

## Why PinVet?

Finding local businesses that genuinely need a better web presence (or don't have a website at all) usually means juggling spreadsheets, slow browser tabs, manual SSL/mobile checks, and generic cold messages.

**PinVet** turns that entire workflow into a single fast, deterministic, zero-browser CLI run:

- **Ingests permitted sources:** direct URLs, local `.csv` / `.txt` files, or the official **Google Places API (New)** (optional, with an in-terminal setup guide and masked per-session API key that is never saved to disk).
- **Audits websites deterministically** via native HTTP + `node:tls` + `cheerio` across availability, SSL/TLS, speed, mobile viewport, local SEO / `LocalBusiness` JSON-LD, conversion CTAs (`tel:`, WhatsApp, booking), and niche-aware signals — plus homepage & max-1 same-origin `/contact` extraction with **per-field provenance**.
- **Ranks transparently** by separating **Technical Opportunity**, **Criteria Fit**, and **Public Activity/Trust** (so active, established businesses outrank 0-review listings without ever claiming a rating proves technical need).
- **Keeps setup frictionless:** progressive `y/N` interactive wizard where optional modules (multi-profile outreach drafts, structured AI build prompts, regional holiday contact windows, BYOK LLM refinement) are strictly opt-in.
- **Outputs clean local reports:** colorful responsive terminal UI + self-contained offline interactive **HTML report** (auto-named per niche & timestamp, e.g. `pinvet-restaurant-bucharest-20261225-2045.html`), plus JSON (`schemaVersion: 1`) and RFC 4180 CSV.

---

##  Screenshots

### Interactive Progressive Wizard (`y/N` Toggles + Masked Places API Setup)
<p align="center">
  <img src="https://raw.githubusercontent.com/Sliaz/PinVet/main/docs/screenshots/terminal-wizard-setup.png" alt="PinVet interactive quick setup wizard with Google Places guide" width="90%" />
</p>

### Multi-Profile Setup & Optional Modules
<p align="center">
  <img src="https://raw.githubusercontent.com/Sliaz/PinVet/main/docs/screenshots/terminal-wizard-profile.png" alt="PinVet optional modules and outreach profile setup" width="90%" />
</p>

### Thematic Terminal Audit Summary & Ranked Leads Table
<p align="center">
  <img src="https://raw.githubusercontent.com/Sliaz/PinVet/main/docs/screenshots/terminal-audit-summary.png" alt="PinVet terminal audit summary with health bar" width="85%" />
</p>
<p align="center">
  <img src="https://raw.githubusercontent.com/Sliaz/PinVet/main/docs/screenshots/terminal-ranked-leads.png" alt="PinVet ranked leads table in terminal" width="90%" />
</p>
<p align="center">
  <img src="https://raw.githubusercontent.com/Sliaz/PinVet/main/docs/screenshots/terminal-ranked-complete.png" alt="PinVet ranked leads completion and report export" width="90%" />
</p>

### Self-Contained Interactive HTML Report (Offline-Ready, Fictional Demo Data)
<p align="center">
  <img src="https://raw.githubusercontent.com/Sliaz/PinVet/main/docs/screenshots/html-overview.png" alt="PinVet interactive HTML report overview with KPIs, filters, and ranked table" width="92%" />
</p>
<p align="center">
  <img src="https://raw.githubusercontent.com/Sliaz/PinVet/main/docs/screenshots/html-lead-detail.png" alt="PinVet lead provenance, explainable 3-dimension scoring, and deterministic audit checks" width="92%" />
</p>
<p align="center">
  <img src="https://raw.githubusercontent.com/Sliaz/PinVet/main/docs/screenshots/html-outreach-prompt.png" alt="PinVet contact windows, grounded outreach draft, and structured AI build prompt" width="92%" />
</p>

---

##  Quickstart

### Prerequisites
- **Node.js `>= 20`**

### Run Instantly with `npx` (Recommended)
```bash
npx pinvet
```

Or install globally:
```bash
npm install -g pinvet
pinvet
```

### Or Build From Source
```bash
git clone https://github.com/Sliaz/PinVet.git
cd PinVet
pnpm install && pnpm build
npm link
pinvet
```

### Step-by-Step Usage

#### 1. Fast Core Audit (URLs only, zero keys needed)
```bash
pinvet scan https://example.com https://example.org
```
Generates a timestamped interactive HTML report (e.g. `./pinvet-report-20261225-2045.html`) and prints a color-coded terminal table.

#### 2. Find Local Businesses Without a Website (Google Places API)
Run `pinvet` and choose **Google Places API**:
1. Follow the built-in 4-step guide to create a restricted **Places API (New)** key in Google Cloud Console.
2. Paste your key at the masked prompt (`*`) — it stays in memory for that run only and is **never written to disk**.
3. Enter business type (e.g. `restaurant`), city/area (e.g. `Bucharest`), max results (`1–60`), and toggle **`Show ONLY businesses that have NO website? → y`**.
4. Toggle optional modules (`outreach`, `prompts`, `schedule`) with simple `y/N` answers.
5. Open the auto-named report (e.g. `open ./pinvet-restaurant-bucharest-20261225-2045.html`).

Or run non-interactively via flags:
```bash
export GOOGLE_PLACES_API_KEY="your-key"
pinvet scan \
  --places "restaurant in Bucharest" \
  --places-limit 40 \
  --business-type restaurant \
  --location Bucharest \
  --only-without-website \
  --country RO \
  --timezone Europe/Bucharest \
  --schedule --outreach --prompts \
  --format html,json,csv
```

#### 3. Audit From a Local CSV / TXT File (100% Free)
Rows with an empty `website` column are preserved and surfaced as `no_website` (`HIGH` opportunity):
```csv
name,website,category,area,phone,listing_url
Bistro Central,bistro-central.ro,restaurant,Bucharest,+40 721 000 111,
Service Auto Rapid,,auto-service,Bucharest,+40 722 000 222,https://maps.google.com/?cid=123
```
```bash
pinvet scan -i ./businesses.csv --business-type restaurant --location Bucharest --outreach --schedule --country RO
```

#### 4. Manage Multiple Outreach Profiles & Custom Scoring Weights
```bash
# Create or list multiple named outreach profiles (e.g. student-ro, freelance-en)
pinvet profile
pinvet profile --list

# Use a specific saved profile in non-interactive scans
pinvet scan -i ./leads.csv --outreach --profile student-ro

# Generate pinvet.config.json to customize scoring weights, thresholds & booking domains
pinvet init
```

---

##  Key Features

### Deterministic Audit Engine
Zero headless browsers, zero flaky renders, tiny install footprint:
| Category | Default Weight | What PinVet Verifies |
| --- | ---: | --- |
| **Availability & Redirects** | 15% | HTTP 2xx status, HTTPS enforcement, redirect chain length (max 5 hops) |
| **SSL / TLS** | 15% | Live `node:tls` peer cert validity, expiry countdown (`<30d` warn, `<7d` fail), TLS `>= 1.2` |
| **Speed & Payload** | 15% | TTFB, total transfer time, `gzip`/`br`/`zstd` compression, HTML size (hard-capped at 2 MB) |
| **Mobile Viewport** | 15% | `<meta name="viewport">` with `width=device-width`, flags `user-scalable=no` anti-patterns |
| **Local SEO & JSON-LD** | 20% | `<title>`, meta description, `<h1>`, canonical, `LocalBusiness` / subtype JSON-LD + NAP |
| **Conversion CTAs** | 20% | Clickable `tel:`, WhatsApp (`wa.me`), booking links/widgets (extensible list), forms/`mailto:` |
| **Niche Signals** | bonus | Lightweight niche checks (restaurant menu/booking, auto-service quote/hours, clinic/salon booking) |

- **Field-Level Provenance:** Every contact field (`phone`, `email`, `whatsapp`, `openingHours`, `rating`, `reviewCount`, `website`) records its exact origin: `places_api`, `csv_input`, `cli_url`, `website_html`, `website_contact_page`, `website_jsonld`, or `missing`. Missing data is **never invented**.
- **SPA & WAF Awareness:** Automatically detects HTTP `403`/`429`/WAF challenges and empty client-rendered JS shells (`#root`/`#app`) and emits explicit warnings instead of silent false negatives.

### Explainable 3-Dimension Ranking
Leads are ordered first by **Opportunity Tier** (`HIGH` → `MEDIUM` → `LOW` → `NONE`), then by a transparent composite score:
- **With public rating/review signals:** `Technical Opportunity (55%) + Criteria Fit (25%) + Activity/Trust (20%)`
- **Without public rating/review signals:** `Technical Opportunity (70%) + Criteria Fit (30%)`
- Listings from Google Places with **0 reviews** receive `Activity/Trust = 0/100` so active, established businesses naturally rise above unreviewed entries.
- Every lead includes a human-readable `rankExplanation[]` and `missingData[]`.

### Rule-Based Contact Windows & Offline Holidays
- Uses verified public opening hours + location timezone + weekday + offline regional public holidays via **`date-holidays`** (150+ countries/regions, zero API keys).
- Automatically avoids public holidays and hospitality lunch/dinner rush hours (`12:00–14:30`, `18:30–21:00`).
- When opening hours are missing, explicitly flags fallback windows as **`ESTIMATE ONLY`** — never presenting guesses as guaranteed "optimal" times.

### Grounded Outreach Drafts (`ro` / `en`) & AI Build Prompts
- **Natural, client-friendly language:** Translates technical findings into plain human language (no raw `TLS` or `JSON-LD` jargon in outreach messages), adapted to channel (`WhatsApp`, `Email`, `Instagram`, `Phone`, `LinkedIn`) and grounded strictly in your saved profile + verified facts.
- **Deterministic by default, opt-in BYOK LLM:** Free and offline by default; optionally polish phrasing with `--llm-provider openai|gemini|anthropic` using your own env API key.
- **Structured AI Build Prompts:** Generates ready-to-copy design/build prompts for external AI assistants, including verified context, high-impact product/design questions to clarify first, short `AGENTS.md` (< 60 lines) + Spec-to-Tickets workflow, phase-based model/agent selection guidance, and transparent skills notes (never claiming to see or activate unavailable skills).

---

##  Security, Privacy & Ethics

| Boundary | Protection Built Into PinVet |
| --- | --- |
| **No Auto-Sending** | PinVet prepares research and drafts strictly for human review. It never sends emails, WhatsApp messages, or external prompts automatically. |
| **Zero Secret Persistence** | Google Places API keys entered in the wizard are masked (`*`), kept in memory for that session only, and **never** written to disk, logs, or reports. BYOK LLM keys are read from env vars only and never serialized. |
| **SSRF & Local Network Guard** | Non-`http(s)` schemes (`file:`, `javascript:`, `ftp:`) are rejected. Private, loopback, and link-local IPs (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.0.0/16`, `::1`, etc.) are blocked across both initial URLs and **every redirect hop** unless `--allow-private` is explicitly passed. |
| **XSS-Safe Offline HTML Report** | Embedded JSON escapes `<`, `>`, `&`, `\u2028`, `\u2029` (`\u003c` etc.); all DOM rendering uses `textContent` and scheme-validated `href`s (zero `innerHTML` on scraped data). |
| **CSV Formula Injection Defense** | Leading `=`, `+`, `-`, `@`, `\t`, `\r` characters in CSV string cells are neutralized with a leading `'` per OWASP guidance (both CLI and browser CSV exports). |
| **Resource Bounds** | 2 MB HTML body cap, max 5 redirects, max 1 same-origin `/contact` fetch per site, per-site `AbortSignal.timeout`, and bounded concurrency (`p-limit`). |
| **Permitted Sources Only** | Never scrapes Google Maps HTML. Google Places uses only the official Places API (New) with a minimal `X-Goog-FieldMask` to minimize billing overhead. |

---

##  CLI Reference

```text
pinvet                        Launch the interactive wizard (TTY)
pinvet wizard                 Explicitly launch the interactive wizard
pinvet scan [urls...]         Run non-interactive audit & report generation
pinvet init [--force]         Create a starter pinvet.config.json
pinvet profile [--list]       Create or list saved outreach profiles
```

Key `pinvet scan` flags:
- `-i, --input <path>` — CSV or TXT file of businesses/URLs
- `--places <query>` / `--places-limit <n>` — Optional Google Places API (New) text search (uses `GOOGLE_PLACES_API_KEY`)
- `--only-without-website` — Keep only businesses with no website listed
- `--business-type <type>` / `--location <area>` — Target niche & location for criteria-fit scoring and report naming
- `--country <code>` / `--timezone <tz>` — ISO region code (e.g. `RO`, `US-CA`) & IANA timezone for holiday-aware contact windows
- `--outreach` / `--prompts` / `--schedule` — Enable optional modules
- `-p, --profile <nameOrPath>` — Saved profile name or standalone JSON path
- `--llm-provider <openai|gemini|anthropic>` — Opt-in BYOK LLM draft refiner
- `-c, --config <path>` — Custom `pinvet.config.json`
- `-o, --out <path>` / `--format <html,json,csv>` — Output path (auto-named with niche & timestamp if omitted) and formats
- `--concurrency <n>` / `--timeout <ms>` — Parallelism & per-site timeout
- `--allow-private` — Opt-in override for auditing localhost/private dev servers
- `--no-color` / `--quiet` — Plain-text / quiet output (also respects `NO_COLOR`)

---

##  Architecture & Development

```text
src/
├── cli.ts              # Entrypoint (wizard, scan, init, profile)
├── pipeline.ts         # Reusable end-to-end scan & report pipeline
├── ui/theme.ts         # Responsive ASCII banner, colors, boxes, score bars
├── config/             # Zod config schema, defaults, multi-profile store
├── wizard/prompts.ts   # Progressive y/N interactive CLI wizard
├── inputs/             # URL normalizer + SSRF guard, CSV/TXT, Places API v1
├── audit/              # HTTP/TLS/HTML transport, /contact extractor, 6+ checks
├── scoring/            # Explainable 3-dimension scoring & tier-first ranking
├── schedule/           # Opening-hours + offline date-holidays contact windows
├── outreach/           # Grounded ro/en templates + opt-in BYOK LLM refiner
├── prompts/            # Structured AI build prompts + model/skill guidance
└── reporters/          # Terminal, JSON (v1), RFC 4180 CSV, single-file HTML
```

### Run Verification Locally
```bash
pnpm install
pnpm typecheck && pnpm build && pnpm test
```
All tests run completely offline using local `node:http` fixture servers and mocked `fetch`.

---

## License

[MIT](./LICENSE)
