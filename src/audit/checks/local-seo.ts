import type { CheckResult } from "../../types.js";
import type { ParsedHtmlContext } from "../html.js";

const LOCAL_BUSINESS_TYPES = new Set([
  "localbusiness",
  "restaurant",
  "foodestablishment",
  "cafeorcoffeeshop",
  "bakery",
  "barorpub",
  "autorepair",
  "automotivebusiness",
  "dentist",
  "medicalclinic",
  "medicalbusiness",
  "physician",
  "hairsalon",
  "beautysalon",
  "dayspa",
  "healthandbeautybusiness",
  "store",
  "hotel",
  "lodgingbusiness",
  "legalservice",
  "professionalservice",
  "homeandconstructionbusiness",
  "sportsactivitylocation",
  "veterinarycare",
]);

function extractSchemaTypes(obj: Record<string, unknown>): string[] {
  const raw = obj["@type"];
  if (typeof raw === "string") return [raw];
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === "string");
  }
  return [];
}

export function checkLocalSeo(ctx: ParsedHtmlContext): CheckResult {
  let score = 0;
  const missing: string[] = [];

  if (ctx.title.length >= 5) {
    score += 20;
  } else {
    missing.push("title");
  }

  if (ctx.metaDescription.length >= 25) {
    score += 20;
  } else {
    missing.push("meta description");
  }

  if (ctx.h1s.length >= 1) {
    score += 15;
  } else {
    missing.push("H1 heading");
  }

  if (ctx.canonical) {
    score += 10;
  } else {
    missing.push("canonical link");
  }

  const detectedTypes: string[] = [];
  let hasLocalBusinessSchema = false;
  let hasNapInSchema = false;

  for (const obj of ctx.jsonLdObjects) {
    const types = extractSchemaTypes(obj);
    detectedTypes.push(...types);
    if (types.some((t) => LOCAL_BUSINESS_TYPES.has(t.toLowerCase()))) {
      hasLocalBusinessSchema = true;
      if (obj.telephone || obj.address || obj.openingHours || obj.openingHoursSpecification) {
        hasNapInSchema = true;
      }
    }
  }

  if (hasLocalBusinessSchema) {
    score += 25;
    if (hasNapInSchema) score += 10;
  } else {
    missing.push("LocalBusiness JSON-LD");
  }

  const status = score >= 75 ? "pass" : score >= 45 ? "warn" : "fail";
  const summary =
    missing.length === 0
      ? `Strong local SEO basics & LocalBusiness JSON-LD (${detectedTypes.slice(0, 2).join(", ")})`
      : `Missing: ${missing.join(", ")}`;

  return {
    category: "localSeo",
    id: "local-seo",
    label: "Local SEO & Structured Data",
    status,
    score,
    summary,
    evidence: {
      title: ctx.title || null,
      metaDescriptionLength: ctx.metaDescription.length,
      h1Count: ctx.h1s.length,
      canonical: ctx.canonical || null,
      jsonLdTypes: [...new Set(detectedTypes)],
      hasLocalBusinessSchema,
      hasNapInSchema,
    },
  };
}
