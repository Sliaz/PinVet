import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config/defaults.js";
import { mergeConfig } from "../src/config/loader.js";
import { buildBusinessFromUrl, missing, provenanced } from "../src/inputs/normalize.js";
import { scoreLead } from "../src/scoring/score.js";
import { buildReportSummary, rankLeads } from "../src/scoring/rank.js";
import type { AuditResult, BusinessRecord } from "../src/types.js";

function makeOkAudit(scores: Record<string, number>): AuditResult {
  return {
    status: "ok",
    finalUrl: "https://example.ro/",
    httpStatus: 200,
    redirectChain: [],
    warnings: [],
    extractedContacts: {},
    auditedAt: "2026-01-10T10:00:00.000Z",
    checks: [
      { category: "availability", id: "availability", label: "Availability", status: scores.availability! >= 75 ? "pass" : "fail", score: scores.availability!, summary: "avail", evidence: {} },
      { category: "ssl", id: "ssl", label: "SSL", status: scores.ssl! >= 75 ? "pass" : "fail", score: scores.ssl!, summary: "ssl", evidence: {} },
      { category: "speed", id: "speed", label: "Speed", status: scores.speed! >= 75 ? "pass" : "warn", score: scores.speed!, summary: "speed", evidence: {} },
      { category: "mobile", id: "mobile", label: "Mobile", status: scores.mobile! >= 75 ? "pass" : "fail", score: scores.mobile!, summary: "mobile", evidence: {} },
      { category: "localSeo", id: "local-seo", label: "Local SEO", status: scores.localSeo! >= 75 ? "pass" : "warn", score: scores.localSeo!, summary: "seo", evidence: {} },
      { category: "cta", id: "cta", label: "CTA", status: scores.cta! >= 75 ? "pass" : "fail", score: scores.cta!, summary: "cta", evidence: {} },
    ],
  };
}

describe("Explainable 3-dimension scoring & ranking", () => {
  it("scores a no_website business as high technical opportunity with transparent reasons", () => {
    const biz: BusinessRecord = {
      ...buildBusinessFromUrl("https://placeholder.example", 0),
      name: "Atelier Auto",
      category: provenanced("auto-service", "csv_input"),
      area: provenanced("Bucharest", "csv_input"),
      phone: provenanced("+40 721 000 000", "csv_input"),
      website: missing("No website"),
    };
    const audit: AuditResult = {
      status: "no_website",
      redirectChain: [],
      checks: [],
      warnings: [],
      extractedContacts: {},
      auditedAt: "2026-01-10T10:00:00.000Z",
    };

    const scoring = scoreLead(biz, audit, DEFAULT_CONFIG, {
      businessType: "auto-service",
      location: "Bucharest",
    });

    expect(scoring.healthScore).toBe(0);
    expect(scoring.technicalOpportunity.score).toBe(100);
    expect(scoring.opportunityTier).toBe("high");
    expect(scoring.criteriaFit.score).toBeGreaterThanOrEqual(90);
    expect(scoring.publicSignals.note).toMatch(/not proof of technical need/i);
  });

  it("keeps publicSignals separate from technicalOpportunity and respects custom weights", () => {
    const bizHighRating: BusinessRecord = {
      ...buildBusinessFromUrl("https://good-site.ro", 0),
      rating: provenanced(4.9, "places_api"),
      reviewCount: provenanced(800, "places_api"),
    };
    const bizNoRating: BusinessRecord = {
      ...buildBusinessFromUrl("https://good-site-2.ro", 1),
    };

    const audit = makeOkAudit({
      availability: 100,
      ssl: 100,
      speed: 100,
      mobile: 100,
      localSeo: 100,
      cta: 0,
    });

    const heavyCtaConfig = mergeConfig({ weights: { cta: 80 } });
    const s1 = scoreLead(bizHighRating, audit, heavyCtaConfig);
    const s2 = scoreLead(bizNoRating, audit, heavyCtaConfig);

    // Public rating must NOT change technicalOpportunity
    expect(s1.technicalOpportunity.score).toBe(s2.technicalOpportunity.score);
    expect(s1.opportunityTier).toBe("high"); // critical gap: cta score === 0
  });

  it("ranks leads deterministically and builds aggregate summary", () => {
    const b1 = buildBusinessFromUrl("https://a.ro", 0);
    const b2 = buildBusinessFromUrl("https://b.ro", 1);

    const aStrong = makeOkAudit({ availability: 100, ssl: 100, speed: 100, mobile: 100, localSeo: 100, cta: 100 });
    const aWeak = makeOkAudit({ availability: 100, ssl: 0, speed: 50, mobile: 0, localSeo: 20, cta: 0 });

    const ranked = rankLeads([
      { business: b1, audit: aStrong, scoring: scoreLead(b1, aStrong, DEFAULT_CONFIG) },
      { business: b2, audit: aWeak, scoring: scoreLead(b2, aWeak, DEFAULT_CONFIG) },
    ]);

    expect(ranked[0]!.rank).toBe(1);
    expect(ranked[0]!.business.name).toBe("b.ro");
    expect(ranked[1]!.rank).toBe(2);

    const summary = buildReportSummary(ranked);
    expect(summary.totalBusinesses).toBe(2);
    expect(summary.highOpportunityCount).toBe(1);
  });

  it("always ranks higher opportunity tiers above 'none' even when 'none' has higher criteriaFit", () => {
    const strongWithContacts: BusinessRecord = {
      ...buildBusinessFromUrl("https://strong.ro", 0),
      name: "Strong Site",
      phone: provenanced("+40 721 000 000", "website_html"),
      email: provenanced("hi@strong.ro", "website_html"),
    };
    const criticalGapNoContacts: BusinessRecord = {
      ...buildBusinessFromUrl("https://gap.ro", 1),
      name: "Critical Gap Site",
    };

    const aNone = makeOkAudit({ availability: 100, ssl: 100, speed: 100, mobile: 100, localSeo: 100, cta: 100 });
    // High overall health except missing CTA (critical gap -> high tier)
    const aHighGap = makeOkAudit({ availability: 100, ssl: 100, speed: 100, mobile: 100, localSeo: 100, cta: 0 });

    const ranked = rankLeads([
      { business: strongWithContacts, audit: aNone, scoring: scoreLead(strongWithContacts, aNone, DEFAULT_CONFIG) },
      { business: criticalGapNoContacts, audit: aHighGap, scoring: scoreLead(criticalGapNoContacts, aHighGap, DEFAULT_CONFIG) },
    ]);

    expect(ranked[0]!.business.name).toBe("Critical Gap Site");
    expect(ranked[0]!.scoring.opportunityTier).toBe("high");
    expect(ranked[1]!.business.name).toBe("Strong Site");
    expect(ranked[1]!.scoring.opportunityTier).toBe("none");
  });

  it("prioritizes established businesses with strong ratings/reviews over 0-review businesses in the same tier", () => {
    const established: BusinessRecord = {
      ...buildBusinessFromUrl("https://placeholder1.example", 0),
      name: "Auto Service JON",
      website: missing("No website"),
      rating: provenanced(4.8, "places_api"),
      reviewCount: provenanced(270, "places_api"),
    };
    const zeroReviews: BusinessRecord = {
      ...buildBusinessFromUrl("https://placeholder2.example", 1),
      name: "Auto Ghost",
      website: missing("No website"),
      sourceListingUrl: provenanced("https://maps.google.com/?cid=999", "places_api"),
      rating: missing(),
      reviewCount: missing(),
    };
    const noSiteAudit: AuditResult = {
      status: "no_website",
      redirectChain: [],
      checks: [],
      warnings: [],
      extractedContacts: {},
      auditedAt: "2026-01-10T10:00:00.000Z",
    };

    const sEst = scoreLead(established, noSiteAudit, DEFAULT_CONFIG);
    const sZero = scoreLead(zeroReviews, noSiteAudit, DEFAULT_CONFIG);

    expect(sEst.publicSignals.activityScore).toBe(100);
    expect(sZero.publicSignals.activityScore).toBe(0);
    expect(sEst.rankScore).toBeGreaterThan(sZero.rankScore);

    const ranked = rankLeads([
      { business: zeroReviews, audit: noSiteAudit, scoring: sZero },
      { business: established, audit: noSiteAudit, scoring: sEst },
    ]);
    expect(ranked[0]!.business.name).toBe("Auto Service JON");
  });
});
