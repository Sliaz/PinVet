import { realpathSync } from "node:fs";
import { Command } from "commander";
import type { LlmProvider } from "./types.js";
import { PINVET_VERSION } from "./types.js";
import { loadConfig, writeStarterConfig } from "./config/loader.js";
import {
  listSavedProfiles,
  loadProfile,
  resolveProfileOption,
} from "./config/profile.js";
import { runProfileWizard, runScanWizard } from "./wizard/prompts.js";
import {
  buildDefaultReportPath,
  runPinVetPipeline,
  type OutputFormat,
} from "./pipeline.js";
import { renderBanner, renderNotice } from "./ui/theme.js";

function parseFormats(raw: string): OutputFormat[] {
  const valid = new Set<OutputFormat>(["html", "json", "csv"]);
  const list = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (list.length === 0) return ["html"];
  for (const item of list) {
    if (!valid.has(item as OutputFormat)) {
      throw new Error(
        `Invalid format "${item}". Supported formats: html, json, csv.`,
      );
    }
  }
  return [...new Set(list)] as OutputFormat[];
}

function parseLlmProvider(raw?: string): LlmProvider | undefined {
  if (!raw) return undefined;
  const norm = raw.trim().toLowerCase();
  if (norm === "openai" || norm === "gemini" || norm === "anthropic") {
    return norm;
  }
  throw new Error(
    `Invalid --llm-provider "${raw}". Supported providers: openai, gemini, anthropic.`,
  );
}

interface ScanCmdOptions {
  input?: string;
  places?: string;
  placesKey?: string;
  placesLimit?: string;
  businessType?: string;
  location?: string;
  country?: string;
  timezone?: string;
  config?: string;
  profile?: string;
  out?: string;
  format: string;
  concurrency?: string;
  timeout?: string;
  outreach?: boolean;
  prompts?: boolean;
  schedule?: boolean;
  onlyWithoutWebsite?: boolean;
  llmProvider?: string;
  allowPrivate?: boolean;
  quiet?: boolean;
}

export function createProgram(): Command {
  const program = new Command();

  program
    .name("pinvet")
    .description(
      "Zero-browser, deterministic CLI-first local-business auditor, outreach prep, and AI prompt generator",
    )
    .version(PINVET_VERSION)
    .option("--no-color", "Disable colored terminal output");

  const getColorOption = (): boolean | undefined => {
    const opts = program.opts<{ color?: boolean }>();
    return opts.color === false ? false : undefined;
  };

  program
    .command("wizard")
    .description("Run the interactive setup & scan wizard (progressive y/N toggles)")
    .option("--allow-private", "Allow auditing loopback/private IPs", false)
    .action(async (cmdOpts: { allowPrivate?: boolean }) => {
      const color = getColorOption();
      const wizard = await runScanWizard({ color });
      const { config } = await loadConfig(undefined, {
        ...(cmdOpts.allowPrivate ? { allowPrivate: true } : {}),
      });

      await runPinVetPipeline({
        urls: wizard.source.kind === "urls" ? wizard.source.urls : undefined,
        inputFile: wizard.source.kind === "file" ? wizard.source.path : undefined,
        placesQuery: wizard.source.kind === "places" ? wizard.source.query : undefined,
        placesApiKey: wizard.source.kind === "places" ? wizard.source.apiKey : undefined,
        placesLimit: wizard.source.kind === "places" ? wizard.source.limit : undefined,
        config,
        criteria: wizard.criteria,
        features: wizard.features,
        profile: wizard.profile,
        formats: wizard.formats,
        outPath: wizard.outPath,
        color,
      });
    });

  program
    .command("scan [urls...]")
    .description("Scan and audit local businesses non-interactively")
    .option("-i, --input <path>", "Path to CSV or TXT file of businesses/URLs")
    .option("--places <query>", "Optional Google Places API (New) text search query")
    .option("--places-key <key>", "Google Places API key (prefer GOOGLE_PLACES_API_KEY env var)")
    .option("--places-limit <n>", "Max Google Places results (1-60)", "20")
    .option("--business-type <type>", "Target business type/niche (e.g. restaurant, auto-service)")
    .option("--location <location>", "Target city/area for criteria-fit scoring")
    .option("--country <code>", "ISO country/region code for holiday awareness (e.g. RO, US-CA)")
    .option("--timezone <tz>", "IANA timezone for contact windows (e.g. Europe/Bucharest)")
    .option("-c, --config <path>", "Path to pinvet.config.json")
    .option("-p, --profile <nameOrPath>", "Saved profile name or path to a profile JSON file")
    .option("-o, --out <path>", "Output file path (auto-named with niche & timestamp if omitted)")
    .option("--format <list>", "Comma-separated output formats: html,json,csv", "html")
    .option("--concurrency <n>", "Parallel site audits")
    .option("--timeout <ms>", "Per-site timeout in milliseconds")
    .option("--outreach", "Generate personalized outreach drafts", false)
    .option("--prompts", "Generate structured AI build prompts", false)
    .option("--schedule", "Generate rule-based contact windows using hours & regional holidays", false)
    .option("--only-without-website", "Keep only businesses that have no website listed", false)
    .option("--llm-provider <provider>", "Opt-in BYOK LLM refiner: openai | gemini | anthropic")
    .option("--allow-private", "Allow auditing loopback/private IPs (disabled by default)", false)
    .option("--quiet", "Suppress terminal summary output", false)
    .action(async (urls: string[], cmdOpts: ScanCmdOptions) => {
      const color = getColorOption();
      const formats = parseFormats(cmdOpts.format);
      const llmProvider = parseLlmProvider(cmdOpts.llmProvider);

      const overrides = {
        ...(cmdOpts.concurrency ? { concurrency: Number(cmdOpts.concurrency) } : {}),
        ...(cmdOpts.timeout ? { timeoutMs: Number(cmdOpts.timeout) } : {}),
        ...(cmdOpts.allowPrivate ? { allowPrivate: true } : {}),
      };

      const { config } = await loadConfig(cmdOpts.config, overrides);
      const profile = cmdOpts.profile
        ? await resolveProfileOption(cmdOpts.profile)
        : cmdOpts.outreach || cmdOpts.prompts
          ? await resolveProfileOption()
          : null;

      const criteria = {
        ...(cmdOpts.businessType ? { businessType: cmdOpts.businessType } : {}),
        ...(cmdOpts.location ? { location: cmdOpts.location } : {}),
        ...(cmdOpts.country ? { countryCode: cmdOpts.country.toUpperCase() } : {}),
        ...(cmdOpts.timezone ? { timezone: cmdOpts.timezone } : {}),
        ...(cmdOpts.onlyWithoutWebsite ? { onlyWithoutWebsite: true } : {}),
      };

      const outPath = cmdOpts.out ?? buildDefaultReportPath(criteria);

      await runPinVetPipeline({
        urls,
        inputFile: cmdOpts.input,
        placesQuery: cmdOpts.places,
        placesApiKey: cmdOpts.placesKey,
        placesLimit: cmdOpts.placesLimit ? Number(cmdOpts.placesLimit) : 20,
        config,
        criteria,
        features: {
          outreach: Boolean(cmdOpts.outreach),
          prompts: Boolean(cmdOpts.prompts),
          schedule: Boolean(cmdOpts.schedule),
          ...(llmProvider ? { llmProvider } : {}),
        },
        profile,
        formats,
        outPath,
        quiet: Boolean(cmdOpts.quiet),
        color,
      });
    });

  program
    .command("init")
    .description("Generate a starter pinvet.config.json in the current directory")
    .option("-f, --force", "Overwrite existing pinvet.config.json", false)
    .option("-o, --out <path>", "Target config file path")
    .action(async (cmdOpts: { force?: boolean; out?: string }) => {
      const color = getColorOption();
      const target = await writeStarterConfig(cmdOpts.out, Boolean(cmdOpts.force));
      console.log(renderBanner({ color }));
      console.log(renderNotice("success", `Created starter config at ${target}`, { color }));
    });

  program
    .command("profile")
    .description("Create, list, or update saved outreach profiles")
    .option("-p, --path <path>", "Save to a specific standalone JSON file instead of the profile store")
    .option("-l, --list", "List all saved profiles", false)
    .action(async (cmdOpts: { path?: string; list?: boolean }) => {
      const color = getColorOption();
      console.log(renderBanner({ color }));
      if (cmdOpts.list) {
        const entries = await listSavedProfiles();
        if (entries.length === 0) {
          console.log(renderNotice("info", "No saved profiles yet. Run `pinvet profile` to create one.", { color }));
        } else {
          for (const e of entries) {
            console.log(`  • ${e.label} (${e.id}) — ${e.profile.role} [${e.profile.language.toUpperCase()} / ${e.profile.channel}]`);
          }
        }
        return;
      }
      const existing = cmdOpts.path ? await loadProfile(cmdOpts.path) : null;
      await runProfileWizard(existing, { color, profilePath: cmdOpts.path });
    });

  return program;
}

function checkDirectExecution(): boolean {
  if (typeof process === "undefined" || !process.argv[1]) return false;
  const raw = process.argv[1];
  if (raw.endsWith("cli.js") || raw.endsWith("cli.ts") || raw.endsWith("/pinvet") || raw.endsWith("\\pinvet")) {
    return true;
  }
  try {
    const resolved = realpathSync(raw);
    return resolved.endsWith("cli.js") || resolved.endsWith("cli.ts");
  } catch {
    return false;
  }
}

if (checkDirectExecution()) {
  const program = createProgram();
  if (process.argv.length <= 2) {
    if (process.stdin.isTTY) {
      program.parseAsync([process.argv[0]!, process.argv[1]!, "wizard"]).catch((err: unknown) => {
        console.error(err instanceof Error ? err.message : String(err));
        process.exitCode = 1;
      });
    } else {
      program.outputHelp();
    }
  } else {
    program.parseAsync(process.argv).catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
  }
}
