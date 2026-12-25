import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config/defaults.js";
import { buildBusinessFromUrl, provenanced } from "../src/inputs/normalize.js";
import { scoreLead } from "../src/scoring/score.js";
import { generateBuildPrompt } from "../src/prompts/builder.js";
import type { AuditResult } from "../src/types.js";

describe("AI build-prompt generator & transparent model/skill recommendations", () => {
  it("generates a structured Romanian build prompt with high-impact clarifications and transparent skills note", () => {
    const biz = {
      ...buildBusinessFromUrl("https://trattoria.ro", 0),
      name: "Trattoria Roma",
      category: provenanced("restaurant", "places_api"),
      phone: provenanced("+40 721 555 000", "places_api"),
    };
    const audit: AuditResult = {
      status: "ok",
      finalUrl: "https://trattoria.ro/",
      httpStatus: 200,
      redirectChain: [],
      warnings: [],
      extractedContacts: {},
      auditedAt: "2026-01-10T10:00:00.000Z",
      checks: [
        {
          category: "mobile",
          id: "mobile",
          label: "Mobile Viewport",
          status: "fail",
          score: 0,
          summary: "Missing viewport meta tag",
          evidence: {},
        },
      ],
    };
    const scoring = scoreLead(biz, audit, DEFAULT_CONFIG, {
      businessType: "restaurant",
    });

    const bp = generateBuildPrompt(biz, audit, scoring, { businessType: "restaurant" }, {
      language: "ro",
    });

    expect(bp.language).toBe("ro");
    expect(bp.prompt).toContain("Trattoria Roma");
    expect(bp.prompt).toContain("Missing viewport meta tag");
    expect(bp.prompt).toContain("Clarificări cu impact mare");
    expect(bp.prompt).toContain("AGENTS.md");
    expect(bp.prompt).toContain("Spec → Tichete");
    expect(bp.highImpactClarifications.length).toBeGreaterThanOrEqual(3);
    expect(bp.modelRecommendations.map((r) => r.phase)).toEqual([
      "architecture",
      "implementation",
      "design",
      "review",
    ]);
    expect(bp.skillsNote).toMatch(/nu poate vedea, activa/i);
  });
});
