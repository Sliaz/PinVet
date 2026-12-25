import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "csv-parse/sync";
import type { BusinessRecord } from "../types.js";
import {
  buildBusinessFromUrl,
  dedupeBusinesses,
  missing,
  normalizeUrl,
  provenanced,
} from "./normalize.js";

function pickColumn(
  row: Record<string, string>,
  aliases: string[],
): string | undefined {
  for (const alias of aliases) {
    const val = row[alias];
    if (val !== undefined && val.trim() !== "") {
      return val.trim();
    }
  }
  return undefined;
}

function normalizeRowKeys(
  row: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) {
    out[k.trim().toLowerCase().replace(/[\s-]+/g, "_")] = v ?? "";
  }
  return out;
}

export function parseTxtContent(
  content: string,
  collectedAt = new Date().toISOString(),
): BusinessRecord[] {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  return dedupeBusinesses(
    lines.map((line, idx) => buildBusinessFromUrl(line, idx, collectedAt)),
  );
}

export function parseCsvContent(
  content: string,
  collectedAt = new Date().toISOString(),
): BusinessRecord[] {
  const rawRows = parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  }) as Array<Record<string, string>>;

  const records: BusinessRecord[] = rawRows.map((raw, idx) => {
    const row = normalizeRowKeys(raw);
    const rawWebsite = pickColumn(row, [
      "website",
      "url",
      "site",
      "domain",
      "website_url",
      "websiteuri",
    ]);

    let websiteField = missing<string>("No website listed in CSV");
    let fallbackName = `Business ${idx + 1}`;
    if (rawWebsite) {
      const norm = normalizeUrl(rawWebsite);
      if (norm.ok) {
        websiteField = provenanced(norm.url, "csv_input", collectedAt);
        fallbackName = norm.hostname.replace(/^www\./, "");
      } else {
        websiteField = provenanced(
          rawWebsite,
          "csv_input",
          collectedAt,
          norm.reason,
        );
      }
    }

    const name =
      pickColumn(row, ["name", "business", "business_name", "company", "title"]) ??
      fallbackName;
    const category = pickColumn(row, ["category", "type", "niche", "industry"]);
    const address = pickColumn(row, ["address", "formatted_address", "street"]);
    const area = pickColumn(row, ["area", "city", "location", "neighborhood"]);
    const phone = pickColumn(row, ["phone", "telephone", "tel", "phone_number"]);
    const email = pickColumn(row, ["email", "e_mail", "contact_email"]);
    const whatsapp = pickColumn(row, ["whatsapp", "wa"]);
    const listingUrl = pickColumn(row, [
      "source_listing_url",
      "listing_url",
      "maps_url",
      "google_maps_url",
      "source_url",
    ]);
    const hoursRaw = pickColumn(row, ["opening_hours", "hours", "schedule"]);
    const ratingStr = pickColumn(row, ["rating", "stars"]);
    const reviewsStr = pickColumn(row, [
      "reviews",
      "review_count",
      "user_rating_count",
    ]);
    const countryCode = pickColumn(row, ["country", "country_code"]);
    const timezone = pickColumn(row, ["timezone", "tz"]);

    const ratingNum =
      ratingStr !== undefined && !Number.isNaN(Number(ratingStr))
        ? Number(ratingStr)
        : null;
    const reviewsNum =
      reviewsStr !== undefined && !Number.isNaN(Number(reviewsStr))
        ? Math.round(Number(reviewsStr))
        : null;

    return {
      id: `csv-${idx + 1}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32)}`,
      name,
      category: category ? provenanced(category, "csv_input", collectedAt) : missing(),
      address: address ? provenanced(address, "csv_input", collectedAt) : missing(),
      area: area ? provenanced(area, "csv_input", collectedAt) : missing(),
      ...(countryCode ? { countryCode: countryCode.toUpperCase() } : {}),
      ...(timezone ? { timezone } : {}),
      website: websiteField,
      sourceListingUrl: listingUrl
        ? provenanced(listingUrl, "csv_input", collectedAt)
        : missing(),
      phone: phone ? provenanced(phone, "csv_input", collectedAt) : missing(),
      email: email ? provenanced(email, "csv_input", collectedAt) : missing(),
      whatsapp: whatsapp ? provenanced(whatsapp, "csv_input", collectedAt) : missing(),
      openingHours: hoursRaw
        ? provenanced(
            { periods: [], raw: [hoursRaw], weekdayDescriptions: [hoursRaw] },
            "csv_input",
            collectedAt,
          )
        : missing(),
      rating:
        ratingNum !== null
          ? provenanced(ratingNum, "csv_input", collectedAt)
          : missing(),
      reviewCount:
        reviewsNum !== null
          ? provenanced(reviewsNum, "csv_input", collectedAt)
          : missing(),
    };
  });

  return dedupeBusinesses(records);
}

export async function loadBusinessesFromFile(
  filePath: string,
): Promise<BusinessRecord[]> {
  const resolved = path.resolve(filePath);
  const content = await readFile(resolved, "utf8");
  const ext = path.extname(resolved).toLowerCase();

  if (ext === ".txt") {
    return parseTxtContent(content);
  }
  return parseCsvContent(content);
}
