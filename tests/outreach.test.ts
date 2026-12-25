import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG } from "../src/config/defaults.js";
import { validateProfile } from "../src/config/profile.js";
import { buildBusinessFromUrl, missing } from "../src/inputs/normalize.js";
import { scoreLead } from "../src/scoring/score.js";
import { generateOutreachDraft } from "../src/outreach/generator.js";
import type { AuditResult, BusinessRecord } from "../src/types.js";

const studentProfileRo = validateProfile({
  name: "Alex",
  role: "student la FMI, specializarea Informatică",
  experienceLevel: "anul 2, proiecte web personale",
  projects: ["site responsive pentru o cafenea locală"],
  services: ["site modern rapid", "optimizare mobil & SEO local"],
  goal: "să vă arăt un scurt demo gratuit pentru prima pagină",
  tone: "friendly",
  length: "short",
  channel: "email",
  language: "ro",
  exclusions: ["agenție"],
});

describe("Outreach draft generator (deterministic + opt-in BYOK LLM)", () => {
  it("generates a grounded Romanian draft for a FMI student without fabricating claims", async () => {
    const biz: BusinessRecord = {
      ...buildBusinessFromUrl("https://service-rapid.ro", 0),
      name: "Service Auto Rapid",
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
    const scoring = scoreLead(biz, audit, DEFAULT_CONFIG);

    const draft = await generateOutreachDraft(biz, audit, scoring, studentProfileRo);
    expect(draft.language).toBe("ro");
    expect(draft.generatedBy).toBe("deterministic");
    expect(draft.subject).toContain("Service Auto Rapid");
    expect(draft.body).toContain("student la FMI, specializarea Informatică");
    expect(draft.body).toContain("site responsive pentru o cafenea locală");
    expect(draft.body.toLowerCase()).not.toContain("agenție");
    expect(draft.body).not.toContain("HTTP Availability");
    expect(draft.body).not.toContain("TLS Certificate");
    expect(draft.body).not.toContain("LocalBusiness JSON-LD");
    expect(draft.body).not.toContain("share a concrete improvement idea");
    expect(draft.disclaimer).toMatch(/never sent automatically/i);
  });

  it("marks conservative draft and surfaces missingInfoPrompts when profile projects are empty", async () => {
    const sparseProfile = validateProfile({
      role: "Freelance web developer",
      experienceLevel: "junior",
      projects: [],
      services: ["website redesign"],
      goal: "offer a brief intro chat",
      language: "en",
    });
    const biz = buildBusinessFromUrl("https://clean.example", 0);
    const audit: AuditResult = {
      status: "ok",
      finalUrl: "https://clean.example/",
      httpStatus: 200,
      redirectChain: [],
      checks: [],
      warnings: [],
      extractedContacts: {},
      auditedAt: "2026-01-10T10:00:00.000Z",
    };
    const scoring = scoreLead(biz, audit, DEFAULT_CONFIG);

    const draft = await generateOutreachDraft(biz, audit, scoring, sparseProfile);
    expect(draft.isConservative).toBe(true);
    expect(draft.missingInfoPrompts.length).toBeGreaterThan(0);
  });

  it("refines via opt-in BYOK LLM when enabled and falls back cleanly if key is missing", async () => {
    const biz = buildBusinessFromUrl("https://bistro.ro", 0);
    const audit: AuditResult = {
      status: "no_website",
      redirectChain: [],
      checks: [],
      warnings: [],
      extractedContacts: {},
      auditedAt: "2026-01-10T10:00:00.000Z",
    };
    const scoring = scoreLead(biz, audit, DEFAULT_CONFIG);

    // 1. Missing key -> safe fallback to deterministic draft
    const prevKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    try {
      const fallback = await generateOutreachDraft(biz, audit, scoring, studentProfileRo, {
        llmProvider: "openai",
      });
      expect(fallback.generatedBy).toBe("deterministic");
      expect(fallback.disclaimer).toContain("OPENAI_API_KEY");
    } finally {
      if (prevKey !== undefined) process.env.OPENAI_API_KEY = prevKey;
    }

    // 2. Mocked BYOK Gemini call -> returns refined draft without leaking key
    const secretKey = "AIza-SECRET-LLM-KEY";
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: "Bună ziua! Sunt Alex, student la FMI. Am pregătit o idee scurtă." }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const refined = await generateOutreachDraft(biz, audit, scoring, studentProfileRo, {
      llmProvider: "gemini",
      apiKey: secretKey,
      fetchFn: mockFetch,
    });

    expect(refined.generatedBy).toBe("llm");
    expect(refined.llmProvider).toBe("gemini");
    expect(refined.body).toContain("student la FMI");
    expect(JSON.stringify(refined)).not.toContain(secretKey);
  });
});
