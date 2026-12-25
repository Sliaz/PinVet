import type { CheckResult } from "../../types.js";
import type { HttpFetchResult } from "../http.js";

export function checkAvailability(
  http: HttpFetchResult,
  suspendedOrParkedReason?: string,
): CheckResult {
  if (!http.ok || http.httpStatus === undefined) {
    return {
      category: "availability",
      id: "availability",
      label: "HTTP Availability & Redirects",
      status: "fail",
      score: 0,
      summary: http.error ?? "Site could not be reached",
      evidence: {
        httpStatus: http.httpStatus ?? null,
        redirectCount: http.redirectChain.length,
        error: http.error ?? null,
      },
    };
  }

  if (suspendedOrParkedReason) {
    return {
      category: "availability",
      id: "availability",
      label: "HTTP Availability & Redirects",
      status: "fail",
      score: 0,
      summary: `${suspendedOrParkedReason} (HTTP ${http.httpStatus} placeholder page)`,
      evidence: {
        httpStatus: http.httpStatus,
        finalUrl: http.finalUrl,
        redirectCount: http.redirectChain.length,
        suspendedOrParked: true,
        reason: suspendedOrParkedReason,
      },
    };
  }

  const is2xx = http.httpStatus >= 200 && http.httpStatus < 300;
  const isHttps = Boolean(http.finalUrl?.startsWith("https://"));
  const redirectCount = http.redirectChain.length;

  let score = 0;
  const issues: string[] = [];

  if (is2xx) {
    score += 55;
  } else {
    issues.push(`HTTP ${http.httpStatus}`);
  }

  if (isHttps) {
    score += 30;
  } else {
    issues.push("not served over HTTPS");
  }

  if (redirectCount <= 2) {
    score += 15;
  } else if (redirectCount <= 3) {
    score += 10;
    issues.push(`${redirectCount} redirects`);
  } else {
    issues.push(`long redirect chain (${redirectCount} hops)`);
  }

  const status = !is2xx ? "fail" : score >= 85 ? "pass" : "warn";
  const summary =
    issues.length === 0
      ? `HTTP ${http.httpStatus} over HTTPS (${redirectCount} redirects)`
      : `HTTP ${http.httpStatus}: ${issues.join(", ")}`;

  return {
    category: "availability",
    id: "availability",
    label: "HTTP Availability & Redirects",
    status,
    score,
    summary,
    evidence: {
      httpStatus: http.httpStatus,
      finalUrl: http.finalUrl,
      isHttps,
      redirectCount,
      redirectChain: http.redirectChain,
    },
  };
}
