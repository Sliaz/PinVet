import type { CheckResult, PinVetConfig } from "../../types.js";
import type { HttpFetchResult } from "../http.js";

export function checkSpeed(
  http: HttpFetchResult,
  config: PinVetConfig,
): CheckResult {
  const ttfb = http.ttfbMs ?? 0;
  const total = http.totalMs ?? ttfb;
  const bytes = http.htmlBytes ?? 0;
  const encoding = http.headers["content-encoding"] ?? "";
  const compressed = /\b(gzip|br|zstd|deflate)\b/i.test(encoding);

  let score = 0;
  const notes: string[] = [];

  if (ttfb <= config.thresholds.ttfbPassMs) {
    score += 55;
  } else if (ttfb <= config.thresholds.ttfbWarnMs) {
    score += 30;
    notes.push(`moderate TTFB (${ttfb}ms)`);
  } else {
    score += 10;
    notes.push(`slow TTFB (${ttfb}ms)`);
  }

  if (compressed) {
    score += 20;
  } else {
    notes.push("no gzip/brotli compression header");
  }

  if (bytes <= config.thresholds.maxHtmlBytes && !http.truncated) {
    score += 25;
  } else {
    score += 5;
    notes.push(`large HTML payload (${Math.round(bytes / 1024)} KB)`);
  }

  const status = score >= 75 ? "pass" : score >= 45 ? "warn" : "fail";
  const summary =
    notes.length === 0
      ? `Fast response (TTFB ${ttfb}ms, ${Math.round(bytes / 1024)} KB${compressed ? `, ${encoding}` : ""})`
      : `TTFB ${ttfb}ms — ${notes.join(", ")}`;

  return {
    category: "speed",
    id: "speed",
    label: "Response Speed & Payload",
    status,
    score,
    summary,
    evidence: {
      ttfbMs: ttfb,
      totalMs: total,
      htmlBytes: bytes,
      contentEncoding: encoding || null,
      truncated: Boolean(http.truncated),
    },
  };
}
