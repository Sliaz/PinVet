import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config/defaults.js";
import {
  loadConfig,
  mergeConfig,
  normalizeWeights,
  writeStarterConfig,
} from "../src/config/loader.js";
import {
  getSavedProfile,
  listSavedProfiles,
  loadProfile,
  resolveProfileOption,
  saveNamedProfile,
  saveProfile,
  validateProfile,
} from "../src/config/profile.js";
import { buildDefaultReportPath } from "../src/pipeline.js";
import {
  renderBanner,
  renderOpportunityBadge,
  renderScoreBar,
  renderSectionHeader,
  renderStatusBadge,
  stripAnsi,
} from "../src/ui/theme.js";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "pinvet-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("Config schema, loader, and weight normalization", () => {
  it("normalizes custom weights to sum to 100", () => {
    const normalized = normalizeWeights({
      availability: 10,
      ssl: 10,
      speed: 10,
      mobile: 10,
      localSeo: 30,
      cta: 30,
    });
    const sum = Object.values(normalized).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(100, 2);
    expect(normalized.localSeo).toBe(30);
    expect(normalized.availability).toBe(10);
  });

  it("normalizes arbitrary positive weights proportionally", () => {
    const normalized = normalizeWeights({
      availability: 1,
      ssl: 1,
      speed: 1,
      mobile: 1,
      localSeo: 2,
      cta: 2,
    });
    const sum = Object.values(normalized).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(100, 2);
    expect(normalized.cta).toBe(25);
    expect(normalized.availability).toBe(12.5);
  });

  it("rejects all-zero weights and invalid thresholds", () => {
    expect(() =>
      normalizeWeights({
        availability: 0,
        ssl: 0,
        speed: 0,
        mobile: 0,
        localSeo: 0,
        cta: 0,
      }),
    ).toThrow(/positive/i);

    expect(() =>
      mergeConfig({
        thresholds: { ttfbPassMs: 2000, ttfbWarnMs: 1000 },
      }),
    ).toThrow(/ttfbPassMs/);
  });

  it("writes starter config, blocks overwrite without --force, and loads partial overrides", async () => {
    const dir = await makeTempDir();
    const cfgPath = path.join(dir, "pinvet.config.json");

    const written = await writeStarterConfig(cfgPath, false);
    expect(written).toBe(cfgPath);

    await expect(writeStarterConfig(cfgPath, false)).rejects.toThrow(/already exists/i);
    await expect(writeStarterConfig(cfgPath, true)).resolves.toBe(cfgPath);

    await writeFile(
      cfgPath,
      JSON.stringify({ concurrency: 8, weights: { cta: 40 } }),
      "utf8",
    );
    const { config, loadedFrom } = await loadConfig(cfgPath);
    expect(loadedFrom).toBe(cfgPath);
    expect(config.concurrency).toBe(8);
    expect(config.timeoutMs).toBe(DEFAULT_CONFIG.timeoutMs);
    const sum = Object.values(config.weights).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(100, 2);
  });
});

describe("User profile persistence & validation", () => {
  it("saves, loads, and validates a realistic student profile", async () => {
    const dir = await makeTempDir();
    const profilePath = path.join(dir, "pinvet.profile.json");

    const missing = await loadProfile(profilePath);
    expect(missing).toBeNull();

    const profile = validateProfile({
      name: "Alex",
      role: "Student at FMI, Computer Science",
      experienceLevel: "2nd year CS student",
      projects: ["Local cafe responsive landing page"],
      services: ["Responsive website redesign", "Local SEO & booking CTA setup"],
      goal: "Offer a free homepage prototype and short intro call",
      tone: "friendly",
      length: "short",
      channel: "email",
      language: "ro",
      exclusions: ["Do not claim agency status"],
    });

    await saveProfile(profile, profilePath);
    const loaded = await loadProfile(profilePath);
    expect(loaded).toEqual(profile);
  });

  it("supports multiple named profiles and resolves by name or file path", async () => {
    const dir = await makeTempDir();
    const storePath = path.join(dir, "profiles.json");

    const p1 = validateProfile({
      name: "Alex",
      role: "Student FMI",
      experienceLevel: "student",
      projects: [],
      services: ["site modern"],
      goal: "ofer demo gratuit",
      language: "ro",
      channel: "whatsapp",
    });
    const p2 = validateProfile({
      name: "Dev",
      role: "Freelance Engineer",
      experienceLevel: "3+ years",
      projects: ["PinVet"],
      services: ["web apps"],
      goal: "offer audit review",
      language: "en",
      channel: "email",
    });

    await saveNamedProfile("Student RO", p1, storePath);
    await saveNamedProfile("Freelance EN", p2, storePath);

    const all = await listSavedProfiles(storePath);
    expect(all).toHaveLength(2);
    expect((await getSavedProfile("student-ro", storePath))?.profile).toEqual(p1);
    expect(await resolveProfileOption("Freelance EN", storePath)).toEqual(p2);
  });

  it("generates unique niche-aware report filenames by default", () => {
    const fixedDate = new Date(2026, 11, 25, 20, 45);
    expect(
      buildDefaultReportPath(
        { businessType: "Restaurant", location: "București" },
        fixedDate,
      ),
    ).toBe("./pinvet-restaurant-bucuresti-20261225-2045.html");

    expect(buildDefaultReportPath({}, fixedDate)).toBe(
      "./pinvet-report-20261225-2045.html",
    );
  });
});

describe("Terminal UI theme", () => {
  it("renders ASCII banner, headers, badges, and score bars cleanly with NO_COLOR", () => {
    const banner = renderBanner({ color: false });
    expect(banner).toContain("Local-Business Web Auditor");
    expect(banner).toBe(stripAnsi(banner));

    const header = renderSectionHeader("Quick Setup", "y/N toggles", { color: false });
    expect(header).toContain("Quick Setup");
    expect(header).toContain("╭");

    expect(renderStatusBadge("pass", { color: false })).toBe("✓ PASS");
    expect(renderOpportunityBadge("high", { color: false })).toBe("● HIGH");

    const bar = renderScoreBar(80, 10, { color: false });
    expect(bar).toContain("████████░░");
    expect(bar).toContain("80");
  });

  it("wraps banner and section headers cleanly to fit narrow terminals without broken borders", () => {
    const narrowWidth = 60;
    const banner = renderBanner({ color: false, width: narrowWidth });
    for (const line of banner.split("\n")) {
      expect(stripAnsi(line).length).toBeLessThanOrEqual(narrowWidth);
    }

    const header = renderSectionHeader(
      "Quick Setup",
      "Essential inputs first — optional extras are simple y/N toggles",
      { color: false, width: narrowWidth },
    );
    const lines = header.split("\n");
    expect(lines.length).toBeGreaterThanOrEqual(4); // multi-line wrapped box
    for (const line of lines) {
      expect(stripAnsi(line).length).toBeLessThanOrEqual(narrowWidth);
    }
  });
});
