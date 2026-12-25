import type {
  BusinessRecord,
  ExtractedContacts,
  FieldSource,
  OpeningHoursData,
  OpeningHoursPeriod,
} from "../types.js";
import { provenanced } from "../inputs/normalize.js";
import type { ParsedHtmlContext } from "./html.js";

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,12}\b/gi;
const IGNORED_EMAIL_EXTENSIONS = /\.(png|jpg|jpeg|gif|svg|webp|css|js|ico)$/i;

const DAY_NAME_MAP: Record<string, number> = {
  sunday: 0,
  sun: 0,
  su: 0,
  monday: 1,
  mon: 1,
  mo: 1,
  tuesday: 2,
  tue: 2,
  tu: 2,
  wednesday: 3,
  wed: 3,
  we: 3,
  thursday: 4,
  thu: 4,
  th: 4,
  friday: 5,
  fri: 5,
  fr: 5,
  saturday: 6,
  sat: 6,
  sa: 6,
};

function cleanPhone(raw: string): string {
  return raw.replace(/^tel:/i, "").trim().replace(/\s+/g, " ");
}

function parseDayOfWeek(raw: string): number | null {
  const cleaned = raw
    .toLowerCase()
    .replace(/^https?:\/\/schema\.org\//, "")
    .trim();
  return DAY_NAME_MAP[cleaned] ?? null;
}

function normalizeTime(raw: string): string | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(raw.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function extractOpeningHoursFromJsonLd(
  objects: Array<Record<string, unknown>>,
): OpeningHoursData | null {
  const periods: OpeningHoursPeriod[] = [];
  const rawList: string[] = [];

  for (const obj of objects) {
    const spec = obj.openingHoursSpecification;
    const specs = Array.isArray(spec) ? spec : spec ? [spec] : [];
    for (const item of specs) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const opens = typeof rec.opens === "string" ? normalizeTime(rec.opens) : null;
      const closes = typeof rec.closes === "string" ? normalizeTime(rec.closes) : null;
      if (!opens || !closes) continue;

      const days = Array.isArray(rec.dayOfWeek)
        ? rec.dayOfWeek
        : rec.dayOfWeek
          ? [rec.dayOfWeek]
          : [];
      for (const d of days) {
        if (typeof d !== "string") continue;
        const dayNum = parseDayOfWeek(d);
        if (dayNum !== null) {
          periods.push({ dayOfWeek: dayNum, open: opens, close: closes });
        }
      }
    }

    const simple = obj.openingHours;
    if (typeof simple === "string" && simple.trim()) {
      rawList.push(simple.trim());
    } else if (Array.isArray(simple)) {
      for (const entry of simple) {
        if (typeof entry === "string" && entry.trim()) rawList.push(entry.trim());
      }
    }
  }

  if (periods.length === 0 && rawList.length === 0) return null;
  return {
    periods,
    ...(rawList.length > 0 ? { raw: rawList, weekdayDescriptions: rawList } : {}),
  };
}

export function extractContactsFromHtml(
  ctx: ParsedHtmlContext,
  pageSource: Extract<FieldSource, "website_html" | "website_contact_page">,
  collectedAt = new Date().toISOString(),
): ExtractedContacts {
  const result: ExtractedContacts = {};

  // 1. JSON-LD telephone, email, openingHours
  for (const obj of ctx.jsonLdObjects) {
    if (!result.phone && typeof obj.telephone === "string" && obj.telephone.trim()) {
      result.phone = provenanced(
        cleanPhone(obj.telephone),
        "website_jsonld",
        collectedAt,
      );
    }
    if (!result.email && typeof obj.email === "string" && obj.email.trim()) {
      const cleaned = obj.email.replace(/^mailto:/i, "").trim();
      if (cleaned.includes("@")) {
        result.email = provenanced(cleaned, "website_jsonld", collectedAt);
      }
    }
  }

  const jsonLdHours = extractOpeningHoursFromJsonLd(ctx.jsonLdObjects);
  if (jsonLdHours) {
    result.openingHours = provenanced(jsonLdHours, "website_jsonld", collectedAt);
  }

  // 2. HTML links: tel:, mailto:, WhatsApp
  for (const link of ctx.links) {
    const hrefLower = link.href.toLowerCase();
    if (!result.phone && hrefLower.startsWith("tel:")) {
      const phone = cleanPhone(link.href);
      if (phone.length >= 6) {
        result.phone = provenanced(phone, pageSource, collectedAt);
      }
    }
    if (!result.email && hrefLower.startsWith("mailto:")) {
      const email = link.href.slice(7).split("?")[0]?.trim() ?? "";
      if (email.includes("@") && !IGNORED_EMAIL_EXTENSIONS.test(email)) {
        result.email = provenanced(email, pageSource, collectedAt);
      }
    }
    if (
      !result.whatsapp &&
      (hrefLower.includes("wa.me/") ||
        hrefLower.includes("api.whatsapp.com/") ||
        hrefLower.includes("whatsapp.com/send"))
    ) {
      result.whatsapp = provenanced(link.href, pageSource, collectedAt);
    }
  }

  // 3. Fallback: visible email in body text
  if (!result.email) {
    const matches = ctx.bodyText.match(EMAIL_REGEX) ?? [];
    const valid = matches.find(
      (m) =>
        !IGNORED_EMAIL_EXTENSIONS.test(m) &&
        !m.toLowerCase().endsWith("@example.com"),
    );
    if (valid) {
      result.email = provenanced(valid, pageSource, collectedAt);
    }
  }

  return result;
}

export function findContactPageUrl(
  ctx: ParsedHtmlContext,
  baseUrl: string,
): string | null {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    return null;
  }

  for (const link of ctx.links) {
    const href = link.href.trim();
    if (!href || href.startsWith("#") || /^(mailto|tel|javascript):/i.test(href)) {
      continue;
    }
    let resolved: URL;
    try {
      resolved = new URL(href, base);
    } catch {
      continue;
    }
    if (resolved.origin !== base.origin) continue;
    if (resolved.pathname === base.pathname) continue;

    const pathLower = resolved.pathname.toLowerCase();
    const textLower = link.text.toLowerCase();
    if (
      /\/(contact|contact-us|contacteaza|despre|program|rezervari|appointment)/i.test(
        pathLower,
      ) ||
      /\b(contact|contacteaz|program|rezerv)/i.test(textLower)
    ) {
      resolved.hash = "";
      return resolved.toString();
    }
  }
  return null;
}

export function mergeExtractedContacts(
  business: BusinessRecord,
  extracted: ExtractedContacts,
): BusinessRecord {
  return {
    ...business,
    phone:
      business.phone.source === "missing" && extracted.phone
        ? extracted.phone
        : business.phone,
    email:
      business.email.source === "missing" && extracted.email
        ? extracted.email
        : business.email,
    whatsapp:
      business.whatsapp.source === "missing" && extracted.whatsapp
        ? extracted.whatsapp
        : business.whatsapp,
    openingHours:
      business.openingHours.source === "missing" && extracted.openingHours
        ? extracted.openingHours
        : business.openingHours,
  };
}
