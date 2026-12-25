import type { CheckResult, PinVetConfig } from "../../types.js";
import type { TlsInspectionResult } from "../tls.js";

export function checkSsl(
  tls: TlsInspectionResult,
  config: PinVetConfig,
): CheckResult {
  if (!tls.isHttps) {
    return {
      category: "ssl",
      id: "ssl",
      label: "HTTPS & TLS Certificate",
      status: "fail",
      score: 0,
      summary: tls.error ?? "No HTTPS / TLS certificate",
      evidence: { isHttps: false },
    };
  }

  if (!tls.valid) {
    return {
      category: "ssl",
      id: "ssl",
      label: "HTTPS & TLS Certificate",
      status: "fail",
      score: 15,
      summary: `Invalid TLS certificate (${tls.authorizationError ?? tls.error ?? "untrusted"})`,
      evidence: {
        isHttps: true,
        valid: false,
        protocol: tls.protocol ?? null,
        issuer: tls.issuer ?? null,
        validTo: tls.validTo ?? null,
        daysUntilExpiry: tls.daysUntilExpiry ?? null,
        authorizationError: tls.authorizationError ?? null,
      },
    };
  }

  const days = tls.daysUntilExpiry;
  const modernTls = tls.protocol === "TLSv1.3" || tls.protocol === "TLSv1.2";

  if (days !== undefined && days < config.thresholds.sslFailDays) {
    return {
      category: "ssl",
      id: "ssl",
      label: "HTTPS & TLS Certificate",
      status: "fail",
      score: 30,
      summary: `TLS certificate expires in ${days} days`,
      evidence: {
        isHttps: true,
        valid: true,
        protocol: tls.protocol ?? null,
        issuer: tls.issuer ?? null,
        validTo: tls.validTo ?? null,
        daysUntilExpiry: days,
      },
    };
  }

  if (days !== undefined && days < config.thresholds.sslWarnDays) {
    return {
      category: "ssl",
      id: "ssl",
      label: "HTTPS & TLS Certificate",
      status: "warn",
      score: 70,
      summary: `Valid TLS (${tls.protocol ?? "unknown"}), but expires soon (${days} days)`,
      evidence: {
        isHttps: true,
        valid: true,
        protocol: tls.protocol ?? null,
        issuer: tls.issuer ?? null,
        validTo: tls.validTo ?? null,
        daysUntilExpiry: days,
      },
    };
  }

  const score = modernTls ? 100 : 80;
  return {
    category: "ssl",
    id: "ssl",
    label: "HTTPS & TLS Certificate",
    status: modernTls ? "pass" : "warn",
    score,
    summary: `Valid TLS (${tls.protocol ?? "TLS"}${days !== undefined ? `, ${days}d left` : ""})`,
    evidence: {
      isHttps: true,
      valid: true,
      protocol: tls.protocol ?? null,
      issuer: tls.issuer ?? null,
      validTo: tls.validTo ?? null,
      daysUntilExpiry: days ?? null,
    },
  };
}
