import { lookup } from "node:dns/promises";
import net from "node:net";
import type { BusinessRecord, FieldSource, ProvenancedValue } from "../types.js";

export function provenanced<T>(
  value: T,
  source: FieldSource,
  collectedAt = new Date().toISOString(),
  note?: string,
): ProvenancedValue<T> {
  return {
    value,
    source,
    collectedAt,
    ...(note ? { note } : {}),
  };
}

export function missing<T>(note?: string): ProvenancedValue<T> {
  return {
    value: null,
    source: "missing",
    ...(note ? { note } : {}),
  };
}

export type NormalizeUrlResult =
  | { ok: true; url: string; hostname: string }
  | { ok: false; reason: string };

export function normalizeUrl(raw: string): NormalizeUrlResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, reason: "Empty URL" };
  }

  // Reject explicit non-http(s) schemes (e.g. javascript:, file:, data:, ftp:)
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(trimmed);
  if (schemeMatch) {
    const scheme = schemeMatch[1]!.toLowerCase();
    if (scheme !== "http" && scheme !== "https") {
      return { ok: false, reason: `Disallowed URL scheme "${scheme}:"` };
    }
  }

  const candidate = schemeMatch ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, reason: `Malformed URL "${trimmed}"` };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: `Disallowed URL protocol "${parsed.protocol}"` };
  }

  if (!parsed.hostname) {
    return { ok: false, reason: "Missing hostname" };
  }

  parsed.hash = "";
  const normalized = parsed.toString();
  return {
    ok: true,
    url: normalized,
    hostname: parsed.hostname.toLowerCase(),
  };
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = (num << 8) | n;
  }
  return num >>> 0;
}

export function isPrivateIp(ipRaw: string): boolean {
  const ip = ipRaw.trim().toLowerCase();
  if (net.isIPv4(ip)) {
    const n = ipv4ToInt(ip);
    if (n === null) return true;
    // 0.0.0.0/8
    if ((n & 0xff000000) >>> 0 === 0x00000000) return true;
    // 10.0.0.0/8
    if ((n & 0xff000000) >>> 0 === 0x0a000000) return true;
    // 100.64.0.0/10 (CGNAT)
    if ((n & 0xffc00000) >>> 0 === 0x64400000) return true;
    // 127.0.0.0/8 (loopback)
    if ((n & 0xff000000) >>> 0 === 0x7f000000) return true;
    // 169.254.0.0/16 (link-local / cloud metadata)
    if ((n & 0xffff0000) >>> 0 === 0xa9fe0000) return true;
    // 172.16.0.0/12
    if ((n & 0xfff00000) >>> 0 === 0xac100000) return true;
    // 192.168.0.0/16
    if ((n & 0xffff0000) >>> 0 === 0xc0a80000) return true;
    // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved
    if ((n & 0xe0000000) >>> 0 === 0xe0000000) return true;
    return false;
  }

  if (net.isIPv6(ip)) {
    if (ip === "::1" || ip === "::") return true;
    if (ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) {
      return true;
    }
    const v4Mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
    if (v4Mapped) {
      return isPrivateIp(v4Mapped[1]!);
    }
    return false;
  }

  return false;
}

export type DnsLookupFn = (
  hostname: string,
) => Promise<Array<{ address: string; family: number }>>;

export async function assertHostAllowed(
  hostnameRaw: string,
  allowPrivate: boolean,
  lookupFn: DnsLookupFn = (h) => lookup(h, { all: true }),
): Promise<{ allowed: boolean; reason?: string; resolvedIps?: string[] }> {
  const hostname = hostnameRaw.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (allowPrivate) {
    return { allowed: true };
  }

  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    return {
      allowed: false,
      reason: `Blocked local/private hostname "${hostname}" (pass --allow-private to override)`,
    };
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      return {
        allowed: false,
        reason: `Blocked private/loopback IP "${hostname}" (pass --allow-private to override)`,
      };
    }
    return { allowed: true, resolvedIps: [hostname] };
  }

  try {
    const records = await lookupFn(hostname);
    const ips = records.map((r) => r.address);
    const blocked = ips.find((ip) => isPrivateIp(ip));
    if (blocked) {
      return {
        allowed: false,
        reason: `Hostname "${hostname}" resolved to private IP "${blocked}" (pass --allow-private to override)`,
        resolvedIps: ips,
      };
    }
    return { allowed: true, resolvedIps: ips };
  } catch {
    // Allow DNS failures to propagate naturally to the HTTP transport error handler
    return { allowed: true };
  }
}

export function buildBusinessFromUrl(
  rawUrl: string,
  index: number,
  collectedAt = new Date().toISOString(),
): BusinessRecord {
  const norm = normalizeUrl(rawUrl);
  const displayName = norm.ok
    ? norm.hostname.replace(/^www\./, "")
    : rawUrl.trim() || `business-${index + 1}`;

  return {
    id: `url-${index + 1}-${displayName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    name: displayName,
    category: missing(),
    address: missing(),
    area: missing(),
    website: norm.ok
      ? provenanced(norm.url, "cli_url", collectedAt)
      : provenanced(rawUrl.trim(), "cli_url", collectedAt, norm.reason),
    sourceListingUrl: missing(),
    phone: missing(),
    email: missing(),
    whatsapp: missing(),
    openingHours: missing(),
    rating: missing(),
    reviewCount: missing(),
  };
}

export function dedupeBusinesses(records: BusinessRecord[]): BusinessRecord[] {
  const seen = new Set<string>();
  const out: BusinessRecord[] = [];
  for (const record of records) {
    const key = record.website.value
      ? `url:${record.website.value.toLowerCase().replace(/\/+$/, "")}`
      : `name:${record.name.toLowerCase().trim()}|addr:${(record.address.value ?? "").toLowerCase().trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(record);
  }
  return out;
}
