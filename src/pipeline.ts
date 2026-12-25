import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  BusinessRecord,
  LeadReportItem,
  OptionalFeatures,
  PinVetConfig,
  PinVetReport,
  SearchCriteria,
  UserProfile,
} from "./types.js";
import { PINVET_VERSION } from "./types.js";
import { buildBusinessFromUrl, dedupeBusinesses } from "./inputs/normalize.js";
import { loadBusinessesFromFile } from "./inputs/file.js";
import { searchGooglePlaces } from "./inputs/places.js";
import { auditBusinesses } from "./audit/runner.js";
import { scoreLead } from "./scoring/score.js";
import { buildReportSummary, rankLeads } from "./scoring/rank.js";
import { recommendContactSchedule } from "./schedule/windows.js";
import { generateOutreachDraft } from "./outreach/generator.js";
import { generateBuildPrompt } from "./prompts/builder.js";
import { renderJsonReport } from "./reporters/json.js";
import { renderCsvReport } from "./reporters/csv.js";
import { renderHtmlReport } from "./reporters/html.js";
import { renderTerminalReport } from "./reporters/terminal.js";
import { createProgress, renderNotice, type ThemeOptions } from "./ui/theme.js";

export type OutputFormat = "html" | "json" | "csv";

export interface PipelineInput {
  urls?: string[];
  inputFile?: string;
  placesQuery?: string;
  placesApiKey?: string;
  placesLimit?: number;
  config: PinVetConfig;
  criteria: SearchCriteria;
  features: OptionalFeatures;
  profile?: UserProfile | null;
  formats: OutputFormat[];
  outPath: string;
  quiet?: boolean;
  color?: boolean;
}

export interface PipelineOutput {
  report: PinVetReport;
  writtenFiles: string[];
  terminalOutput: string;
}

const FALLBACK_PROFILE: UserProfile = {
  role: "independent web developer",
  experienceLevel: "not specified (run `pinvet profile` to customize)",
  projects: [],
  services: ["website improvements", "mobile UX & local SEO"],
  goal: "share a few concrete observations and offer a quick intro chat",
  tone: "friendly",
  length: "short",
  channel: "email",
  language: "en",
  exclusions: [],
};

function slugifyPart(raw?: string): string {
  if (!raw) return "";
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

export function buildDefaultReportPath(
  criteria?: SearchCriteria,
  now = new Date(),
): string {
  const typeSlug = slugifyPart(criteria?.businessType);
  const locSlug = slugifyPart(criteria?.location);
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}`;

  const parts = ["pinvet", typeSlug || "report", locSlug || null, stamp].filter(
    Boolean,
  );
  return `./${parts.join("-")}.html`;
}

function resolveFormatPath(
  baseOutPath: string,
  format: OutputFormat,
  totalFormats: number,
): string {
  const resolved = path.resolve(baseOutPath);
  if (totalFormats === 1) return resolved;
  const parsed = path.parse(resolved);
  const baseName =
    parsed.ext.toLowerCase() === ".html" ||
    parsed.ext.toLowerCase() === ".json" ||
    parsed.ext.toLowerCase() === ".csv"
      ? parsed.name
      : parsed.base;
  return path.join(parsed.dir, `${baseName}.${format}`);
}

export async function runPinVetPipeline(
  input: PipelineInput,
): Promise<PipelineOutput> {
  const collectedAt = new Date().toISOString();
  const themeOpts: ThemeOptions = { color: input.color };
  const rawRecords: BusinessRecord[] = [];

  if (input.urls && input.urls.length > 0) {
    rawRecords.push(
      ...input.urls.map((u, idx) => buildBusinessFromUrl(u, idx, collectedAt)),
    );
  }

  if (input.inputFile) {
    const fileRecords = await loadBusinessesFromFile(input.inputFile);
    rawRecords.push(...fileRecords);
  }

  if (input.placesQuery) {
    const placesRecords = await searchGooglePlaces({
      query: input.placesQuery,
      apiKey: input.placesApiKey,
      limit: input.placesLimit ?? 20,
    });
    rawRecords.push(...placesRecords);
  }

  let businesses = dedupeBusinesses(rawRecords);
  if (input.criteria.onlyWithoutWebsite) {
    businesses = businesses.filter((b) => !b.website.value);
  } else if (input.criteria.onlyWithWebsite) {
    businesses = businesses.filter((b) => Boolean(b.website.value));
  }

  if (businesses.length === 0) {
    throw new Error(
      input.criteria.onlyWithoutWebsite
        ? "No businesses without a website were found in the provided source."
        : "No businesses to audit. Provide URLs, --input <csv/txt>, or --places <query>.",
    );
  }

  const progress = createProgress(businesses.length, {
    color: input.color,
    quiet: input.quiet,
  });

  const audited = await auditBusinesses(
    businesses,
    input.config,
    input.criteria,
    (done, biz) => progress.update(done, biz.name),
  );
  progress.finish(`Audited ${audited.length} business(es).`);

  const effectiveProfile = input.profile ?? FALLBACK_PROFILE;

  const unranked: Array<Omit<LeadReportItem, "rank">> = await Promise.all(
    audited.map(async ({ business, audit }) => {
      const scoring = scoreLead(business, audit, input.config, input.criteria);

      const schedule = input.features.schedule
        ? recommendContactSchedule(business, {
            countryCode:
              input.criteria.countryCode ?? input.config.defaultCountryCode,
            timezone: input.criteria.timezone ?? input.config.defaultTimezone,
            nicheHint: input.criteria.businessType,
          })
        : undefined;

      const outreach = input.features.outreach
        ? await generateOutreachDraft(
            business,
            audit,
            scoring,
            effectiveProfile,
            {
              llmProvider: input.features.llmProvider,
            },
          )
        : undefined;

      const buildPrompt = input.features.prompts
        ? generateBuildPrompt(business, audit, scoring, input.criteria, {
            language: effectiveProfile.language,
            profile: effectiveProfile,
          })
        : undefined;

      return {
        business,
        audit,
        scoring,
        ...(schedule ? { schedule } : {}),
        ...(outreach ? { outreach } : {}),
        ...(buildPrompt ? { buildPrompt } : {}),
      };
    }),
  );

  const leads = rankLeads(unranked);
  const report: PinVetReport = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    toolVersion: PINVET_VERSION,
    criteria: input.criteria,
    enabledFeatures: input.features,
    summary: buildReportSummary(leads),
    leads,
  };

  const writtenFiles: string[] = [];
  for (const fmt of input.formats) {
    const filePath = resolveFormatPath(input.outPath, fmt, input.formats.length);
    await mkdir(path.dirname(filePath), { recursive: true });
    const content =
      fmt === "html"
        ? renderHtmlReport(report)
        : fmt === "json"
          ? renderJsonReport(report)
          : renderCsvReport(report);
    await writeFile(filePath, content, "utf8");
    writtenFiles.push(filePath);
  }

  const terminalOutput = renderTerminalReport(report, {
    color: input.color,
    includeBanner: true,
  });

  if (!input.quiet) {
    console.log(terminalOutput);
    for (const file of writtenFiles) {
      console.log(renderNotice("success", `Wrote report: ${file}`, themeOpts));
    }
  }

  return { report, writtenFiles, terminalOutput };
}
