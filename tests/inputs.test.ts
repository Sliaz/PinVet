import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  assertHostAllowed,
  isPrivateIp,
  normalizeUrl,
} from "../src/inputs/normalize.js";
import { loadBusinessesFromFile } from "../src/inputs/file.js";
import {
  PLACES_MINIMAL_FIELD_MASK,
  searchGooglePlaces,
} from "../src/inputs/places.js";

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");

describe("URL normalization and SSRF guard", () => {
  it("normalizes bare domains and strips fragments", () => {
    const res = normalizeUrl("bistro-central.ro/menu#top");
    expect(res).toEqual({
      ok: true,
      url: "https://bistro-central.ro/menu",
      hostname: "bistro-central.ro",
    });
  });

  it("rejects unsafe non-http(s) schemes", () => {
    expect(normalizeUrl("file:///etc/passwd").ok).toBe(false);
    expect(normalizeUrl("javascript:alert(1)").ok).toBe(false);
    expect(normalizeUrl("ftp://example.com").ok).toBe(false);
  });

  it("detects private, loopback, and link-local IPs", () => {
    expect(isPrivateIp("127.0.0.1")).toBe(true);
    expect(isPrivateIp("10.0.0.5")).toBe(true);
    expect(isPrivateIp("192.168.1.10")).toBe(true);
    expect(isPrivateIp("169.254.169.254")).toBe(true);
    expect(isPrivateIp("::1")).toBe(true);
    expect(isPrivateIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateIp("93.184.216.34")).toBe(false);
  });

  it("blocks localhost and DNS resolutions to private IPs unless allowPrivate is true", async () => {
    const localBlocked = await assertHostAllowed("localhost", false);
    expect(localBlocked.allowed).toBe(false);

    const localAllowed = await assertHostAllowed("localhost", true);
    expect(localAllowed.allowed).toBe(true);

    const dnsRebind = await assertHostAllowed("sneaky.example", false, async () => [
      { address: "127.0.0.1", family: 4 },
    ]);
    expect(dnsRebind.allowed).toBe(false);

    const publicOk = await assertHostAllowed("example.com", false, async () => [
      { address: "93.184.216.34", family: 4 },
    ]);
    expect(publicOk.allowed).toBe(true);
  });
});

describe("CSV and TXT business loaders", () => {
  it("loads CSV with provenance, preserves no-website rows, and deduplicates URLs", async () => {
    const records = await loadBusinessesFromFile(
      path.join(FIXTURES_DIR, "sample-businesses.csv"),
    );
    expect(records).toHaveLength(2);

    const bistro = records[0]!;
    expect(bistro.name).toBe("Bistro Central");
    expect(bistro.website).toMatchObject({
      value: "https://bistro-central.ro/",
      source: "csv_input",
    });
    expect(bistro.rating).toMatchObject({ value: 4.6, source: "csv_input" });

    const autoService = records[1]!;
    expect(autoService.name).toBe("Service Auto Rapid");
    expect(autoService.website.value).toBeNull();
    expect(autoService.website.source).toBe("missing");
    expect(autoService.phone).toMatchObject({
      value: "+40 722 000 222",
      source: "csv_input",
    });
  });

  it("loads TXT URL lists, ignoring comments and deduplicating", async () => {
    const records = await loadBusinessesFromFile(
      path.join(FIXTURES_DIR, "sample-urls.txt"),
    );
    expect(records).toHaveLength(2);
    expect(records[0]!.website.value).toBe("https://example.com/");
    expect(records[1]!.website.value).toBe("https://example.org/about");
  });
});

describe("Google Places API (New) client", () => {
  it("throws actionable setup error when API key is missing", async () => {
    const prev = process.env.GOOGLE_PLACES_API_KEY;
    delete process.env.GOOGLE_PLACES_API_KEY;
    try {
      await expect(
        searchGooglePlaces({ query: "dentist in Bucharest" }),
      ).rejects.toThrow(/GOOGLE_PLACES_API_KEY/);
    } finally {
      if (prev !== undefined) process.env.GOOGLE_PLACES_API_KEY = prev;
    }
  });

  it("sends minimal X-Goog-FieldMask, maps opening hours & provenance, and never leaks key", async () => {
    const secretKey = "AIza-SECRET-DO-NOT-LEAK";
    const mockFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers["X-Goog-FieldMask"]).toBe(PLACES_MINIMAL_FIELD_MASK);
      expect(headers["X-Goog-Api-Key"]).toBe(secretKey);

      return new Response(
        JSON.stringify({
          places: [
            {
              id: "place-123",
              displayName: { text: "Trattoria Roma" },
              formattedAddress: "Str. Victoriei 10, Bucharest",
              internationalPhoneNumber: "+40 21 555 1234",
              websiteUri: "https://trattoriaroma.ro",
              googleMapsUri: "https://maps.google.com/?cid=123",
              primaryTypeDisplayName: { text: "Italian restaurant" },
              rating: 4.7,
              userRatingCount: 310,
              regularOpeningHours: {
                periods: [
                  { open: { day: 1, hour: 11, minute: 0 }, close: { day: 1, hour: 22, minute: 30 } },
                ],
                weekdayDescriptions: ["Monday: 11:00 AM – 10:30 PM"],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const results = await searchGooglePlaces({
      query: "restaurant Bucharest",
      apiKey: secretKey,
      limit: 5,
      fetchFn: mockFetch,
    });

    expect(results).toHaveLength(1);
    const r = results[0]!;
    expect(r.name).toBe("Trattoria Roma");
    expect(r.website).toMatchObject({
      value: "https://trattoriaroma.ro/",
      source: "places_api",
    });
    expect(r.email.source).toBe("missing");
    expect(r.openingHours.source).toBe("places_api");
    expect(r.openingHours.value?.periods).toEqual([
      { dayOfWeek: 1, open: "11:00", close: "22:30" },
    ]);
    expect(JSON.stringify(results)).not.toContain(secretKey);
  });

  it("never leaks API key on HTTP errors", async () => {
    const secretKey = "AIza-TOP-SECRET";
    const mockFetch = vi.fn(async () => new Response("Forbidden", { status: 403 })) as unknown as typeof fetch;

    let caughtMessage = "";
    try {
      await searchGooglePlaces({
        query: "bakery",
        apiKey: secretKey,
        fetchFn: mockFetch,
      });
    } catch (err) {
      caughtMessage = err instanceof Error ? err.message : String(err);
    }
    expect(caughtMessage).toContain("HTTP 403");
    expect(caughtMessage).not.toContain(secretKey);
  });
});
