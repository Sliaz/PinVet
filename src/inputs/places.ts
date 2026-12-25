import type {
  BusinessRecord,
  OpeningHoursData,
  OpeningHoursPeriod,
} from "../types.js";
import { dedupeBusinesses, missing, normalizeUrl, provenanced } from "./normalize.js";

export const PLACES_TEXT_SEARCH_ENDPOINT =
  "https://places.googleapis.com/v1/places:searchText";

export const PLACES_MINIMAL_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.googleMapsUri",
  "places.primaryType",
  "places.primaryTypeDisplayName",
  "places.rating",
  "places.userRatingCount",
  "places.regularOpeningHours",
  "nextPageToken",
].join(",");

interface GooglePlaceTimePoint {
  day?: number;
  hour?: number;
  minute?: number;
}

interface GooglePlacePeriod {
  open?: GooglePlaceTimePoint;
  close?: GooglePlaceTimePoint;
}

interface GooglePlaceItem {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  primaryType?: string;
  primaryTypeDisplayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  regularOpeningHours?: {
    periods?: GooglePlacePeriod[];
    weekdayDescriptions?: string[];
  };
}

interface GooglePlacesResponse {
  places?: GooglePlaceItem[];
  nextPageToken?: string;
  error?: { message?: string; status?: string };
}

export interface PlacesSearchOptions {
  query: string;
  apiKey?: string;
  limit?: number;
  languageCode?: string;
  fetchFn?: typeof fetch;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function mapOpeningHours(
  raw?: GooglePlaceItem["regularOpeningHours"],
): OpeningHoursData | null {
  if (!raw) return null;
  const periods: OpeningHoursPeriod[] = [];
  for (const p of raw.periods ?? []) {
    if (
      p.open?.day !== undefined &&
      p.open.hour !== undefined &&
      p.close?.hour !== undefined
    ) {
      periods.push({
        dayOfWeek: p.open.day,
        open: `${pad2(p.open.hour)}:${pad2(p.open.minute ?? 0)}`,
        close: `${pad2(p.close.hour)}:${pad2(p.close.minute ?? 0)}`,
      });
    }
  }
  return {
    periods,
    ...(raw.weekdayDescriptions
      ? { weekdayDescriptions: raw.weekdayDescriptions }
      : {}),
  };
}

export async function searchGooglePlaces(
  options: PlacesSearchOptions,
): Promise<BusinessRecord[]> {
  const apiKey = (options.apiKey ?? process.env.GOOGLE_PLACES_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new Error(
      "Missing Google Places API key. Set GOOGLE_PLACES_API_KEY in your environment (or pass --places-key). Note: Google Places API (New) is optional and billed per request; you can run PinVet for free with URLs or a CSV file.",
    );
  }

  const limit = Math.max(1, Math.min(60, Math.round(options.limit ?? 20)));
  const fetchFn = options.fetchFn ?? fetch;
  const collectedAt = new Date().toISOString();
  const collected: GooglePlaceItem[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 3 && collected.length < limit; page++) {
    const pageSize = Math.min(20, limit - collected.length);
    const body: Record<string, unknown> = {
      textQuery: options.query,
      pageSize,
      ...(options.languageCode ? { languageCode: options.languageCode } : {}),
      ...(pageToken ? { pageToken } : {}),
    };

    const res = await fetchFn(PLACES_TEXT_SEARCH_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": PLACES_MINIMAL_FIELD_MASK,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      // Never include apiKey in error messages
      throw new Error(
        `Google Places API request failed with HTTP ${res.status} (${res.statusText || "error"}). Verify your API key permissions and Places API (New) billing settings.`,
      );
    }

    const data = (await res.json()) as GooglePlacesResponse;
    if (data.error?.message) {
      throw new Error(`Google Places API error: ${data.error.message}`);
    }

    const items = data.places ?? [];
    collected.push(...items);
    pageToken = data.nextPageToken;
    if (!pageToken || items.length === 0) break;
  }

  const records: BusinessRecord[] = collected.slice(0, limit).map((item, idx) => {
    const name = item.displayName?.text?.trim() || `Place ${idx + 1}`;
    const phoneVal = item.internationalPhoneNumber || item.nationalPhoneNumber;
    const categoryVal =
      item.primaryTypeDisplayName?.text || item.primaryType?.replace(/_/g, " ");
    const hours = mapOpeningHours(item.regularOpeningHours);

    let websiteField = missing<string>("No website listed in Google Places");
    if (item.websiteUri) {
      const norm = normalizeUrl(item.websiteUri);
      websiteField = norm.ok
        ? provenanced(norm.url, "places_api", collectedAt)
        : provenanced(item.websiteUri, "places_api", collectedAt, norm.reason);
    }

    return {
      id: item.id ? `places-${item.id}` : `places-${idx + 1}`,
      name,
      category: categoryVal
        ? provenanced(categoryVal, "places_api", collectedAt)
        : missing(),
      address: item.formattedAddress
        ? provenanced(item.formattedAddress, "places_api", collectedAt)
        : missing(),
      area: missing(),
      website: websiteField,
      sourceListingUrl: item.googleMapsUri
        ? provenanced(item.googleMapsUri, "places_api", collectedAt)
        : missing(),
      phone: phoneVal
        ? provenanced(phoneVal, "places_api", collectedAt)
        : missing(),
      email: missing("Google Places API does not provide email addresses"),
      whatsapp: missing(),
      openingHours: hours
        ? provenanced(hours, "places_api", collectedAt)
        : missing(),
      rating:
        typeof item.rating === "number"
          ? provenanced(item.rating, "places_api", collectedAt)
          : missing(),
      reviewCount:
        typeof item.userRatingCount === "number"
          ? provenanced(item.userRatingCount, "places_api", collectedAt)
          : missing(),
    };
  });

  return dedupeBusinesses(records);
}
