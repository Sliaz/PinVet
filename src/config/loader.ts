import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { AuditWeights, PinVetConfig } from "../types.js";
import {
  createStarterConfigJson,
  DEFAULT_CONFIG,
  DEFAULT_CONFIG_FILENAME,
} from "./defaults.js";

const weightsSchema = z
  .object({
    availability: z.number().min(0).max(100).optional(),
    ssl: z.number().min(0).max(100).optional(),
    speed: z.number().min(0).max(100).optional(),
    mobile: z.number().min(0).max(100).optional(),
    localSeo: z.number().min(0).max(100).optional(),
    cta: z.number().min(0).max(100).optional(),
  })
  .strict();

const thresholdsSchema = z
  .object({
    ttfbPassMs: z.number().positive().optional(),
    ttfbWarnMs: z.number().positive().optional(),
    maxHtmlBytes: z.number().positive().optional(),
    sslWarnDays: z.number().int().min(1).optional(),
    sslFailDays: z.number().int().min(0).optional(),
    highOpportunityMaxHealth: z.number().min(0).max(100).optional(),
    mediumOpportunityMaxHealth: z.number().min(0).max(100).optional(),
    lowOpportunityMaxHealth: z.number().min(0).max(100).optional(),
  })
  .strict();

export const partialConfigSchema = z
  .object({
    weights: weightsSchema.optional(),
    thresholds: thresholdsSchema.optional(),
    bookingDomains: z.array(z.string().min(1)).optional(),
    concurrency: z.number().int().min(1).max(32).optional(),
    timeoutMs: z.number().int().min(1000).max(60_000).optional(),
    maxRedirects: z.number().int().min(0).max(10).optional(),
    maxHtmlBytes: z.number().int().min(32 * 1024).max(10 * 1024 * 1024).optional(),
    allowPrivate: z.boolean().optional(),
    defaultCountryCode: z.string().min(2).max(10).optional(),
    defaultTimezone: z.string().min(2).max(64).optional(),
  })
  .strict();

export function normalizeWeights(weights: AuditWeights): AuditWeights {
  const keys = Object.keys(weights) as Array<keyof AuditWeights>;
  const sum = keys.reduce((acc, k) => acc + weights[k], 0);
  if (sum <= 0) {
    throw new Error("Audit weights must sum to a positive number.");
  }
  const normalized = {} as AuditWeights;
  let running = 0;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!;
    if (i === keys.length - 1) {
      normalized[key] = Number((100 - running).toFixed(2));
    } else {
      const val = Number(((weights[key] / sum) * 100).toFixed(2));
      normalized[key] = val;
      running += val;
    }
  }
  return normalized;
}

export function mergeConfig(
  rawPartial?: unknown,
  overrides?: Partial<PinVetConfig>,
): PinVetConfig {
  const parsed = rawPartial ? partialConfigSchema.parse(rawPartial) : {};

  const mergedWeights: AuditWeights = {
    ...DEFAULT_CONFIG.weights,
    ...(parsed.weights ?? {}),
    ...(overrides?.weights ?? {}),
  };

  const mergedThresholds = {
    ...DEFAULT_CONFIG.thresholds,
    ...(parsed.thresholds ?? {}),
    ...(overrides?.thresholds ?? {}),
  };

  if (mergedThresholds.ttfbPassMs > mergedThresholds.ttfbWarnMs) {
    throw new Error("thresholds.ttfbPassMs cannot exceed thresholds.ttfbWarnMs.");
  }

  return {
    weights: normalizeWeights(mergedWeights),
    thresholds: mergedThresholds,
    bookingDomains:
      overrides?.bookingDomains ??
      parsed.bookingDomains ??
      DEFAULT_CONFIG.bookingDomains,
    concurrency:
      overrides?.concurrency ?? parsed.concurrency ?? DEFAULT_CONFIG.concurrency,
    timeoutMs:
      overrides?.timeoutMs ?? parsed.timeoutMs ?? DEFAULT_CONFIG.timeoutMs,
    maxRedirects:
      overrides?.maxRedirects ??
      parsed.maxRedirects ??
      DEFAULT_CONFIG.maxRedirects,
    maxHtmlBytes:
      overrides?.maxHtmlBytes ??
      parsed.maxHtmlBytes ??
      DEFAULT_CONFIG.maxHtmlBytes,
    allowPrivate:
      overrides?.allowPrivate ??
      parsed.allowPrivate ??
      DEFAULT_CONFIG.allowPrivate,
    defaultCountryCode:
      overrides?.defaultCountryCode ?? parsed.defaultCountryCode,
    defaultTimezone: overrides?.defaultTimezone ?? parsed.defaultTimezone,
  };
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function loadConfig(
  configPath?: string,
  overrides?: Partial<PinVetConfig>,
): Promise<{ config: PinVetConfig; loadedFrom?: string }> {
  const candidate = configPath
    ? path.resolve(configPath)
    : path.resolve(process.cwd(), DEFAULT_CONFIG_FILENAME);

  const exists = await fileExists(candidate);
  if (!exists) {
    if (configPath) {
      throw new Error(`Config file not found: ${candidate}`);
    }
    return { config: mergeConfig(undefined, overrides) };
  }

  const rawText = await readFile(candidate, "utf8");
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawText);
  } catch (err) {
    throw new Error(
      `Invalid JSON in config file ${candidate}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  return {
    config: mergeConfig(rawJson, overrides),
    loadedFrom: candidate,
  };
}

export async function writeStarterConfig(
  targetPath = path.resolve(process.cwd(), DEFAULT_CONFIG_FILENAME),
  force = false,
): Promise<string> {
  const resolved = path.resolve(targetPath);
  if (!force && (await fileExists(resolved))) {
    throw new Error(
      `Config file already exists at ${resolved}. Pass --force to overwrite.`,
    );
  }
  await writeFile(resolved, createStarterConfigJson(), "utf8");
  return resolved;
}
