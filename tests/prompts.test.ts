import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config/defaults.js";
import { buildBusinessFromUrl, provenanced } from "../src/inputs/normalize.js";
import { scoreLead } from "../src/scoring/score.js";
import { generateBuildPrompt } from "../src/prompts/builder.js";
import type { AuditResult } from "../src/types.js";

describe("AI build-prompt generator & transparent model/skill recommendations", () => {
  it("generates a comprehensive Romanian build prompt with anti-slop UI/UX, legal/GDPR/cookies/ANPC, AGENTS.md, tickets, and transparent skills note", () => {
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
      countryCode: "RO",
    });

    const bp = generateBuildPrompt(
      biz,
      audit,
      scoring,
      { businessType: "restaurant", countryCode: "RO" },
      { language: "ro" },
    );

    expect(bp.language).toBe("ro");
    expect(bp.prompt).toContain("Trattoria Roma");
    expect(bp.prompt).toContain("Missing viewport meta tag");
    expect(bp.prompt).toContain("Clarificări cu impact mare");
    expect(bp.prompt).toContain("Anti-AI-Slop");
    expect(bp.prompt).toContain("Politica de confidențialitate (GDPR)");
    expect(bp.prompt).toContain("Termeni și condiții");
    expect(bp.prompt).toContain("Politica de cookies");
    expect(bp.prompt).toContain("ANPC");
    expect(bp.prompt).toContain("AGENTS.md");
    expect(bp.prompt).toContain("Spec → Tichete");
    expect(bp.prompt).toContain("adversarial-review");
    expect(bp.prompt).toContain("frontend-design");
    expect(bp.highImpactClarifications.length).toBeGreaterThanOrEqual(4);
    expect(bp.modelRecommendations.map((r) => r.phase)).toEqual([
      "architecture",
      "design",
      "implementation",
      "review",
    ]);
    expect(bp.skillsNote).toMatch(/nu poate vedea, instala sau activa/i);
  });

  it("generates an English build prompt with GDPR/cookies, anti-slop rules, and ticket workflow", () => {
    const biz = buildBusinessFromUrl("https://bistro.example", 0);
    const audit: AuditResult = {
      status: "no_website",
      redirectChain: [],
      checks: [],
      warnings: [],
      extractedContacts: {},
      auditedAt: "2026-01-10T10:00:00.000Z",
    };
    const scoring = scoreLead(biz, audit, DEFAULT_CONFIG);
    const bp = generateBuildPrompt(biz, audit, scoring, {}, { language: "en" });

    expect(bp.language).toBe("en");
    expect(bp.prompt).toContain("Anti-AI-Slop");
    expect(bp.prompt).toContain("Privacy Policy");
    expect(bp.prompt).toContain("Terms & Conditions");
    expect(bp.prompt).toContain("Cookie Policy");
    expect(bp.prompt).toContain("AGENTS.md");
    expect(bp.prompt).toContain("Spec → Vertical Tickets");
    expect(bp.skillsNote).toMatch(/cannot inspect, install, or activate/i);
  });
});
