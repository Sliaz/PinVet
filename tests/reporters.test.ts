import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config/defaults.js";
import { buildBusinessFromUrl, provenanced } from "../src/inputs/normalize.js";
import { scoreLead } from "../src/scoring/score.js";
import { buildReportSummary, rankLeads } from "../src/scoring/rank.js";
import { renderTerminalReport } from "../src/reporters/terminal.js";
import { renderJsonReport } from "../src/reporters/json.js";
import { escapeCsvCell, renderCsvReport } from "../src/reporters/csv.js";
import { renderHtmlReport } from "../src/reporters/html.js";
import type { AuditResult, PinVetReport } from "../src/types.js";
import { PINVET_VERSION } from "../src/types.js";

function makeSampleReport(hostileName?: string): PinVetReport {
  const biz = {
    ...buildBusinessFromUrl("https://bistro.ro", 0),
    name: hostileName ?? "Bistro Central",
    phone: provenanced("+40 721 111 222", "website_html"),
    email: provenanced("hello@bistro.ro", "website_contact_page"),
  };
  const audit: AuditResult = {
    status: "ok",
    finalUrl: "https://bistro.ro/",
    httpStatus: 200,
    redirectChain: [],
    checks: [
      {
        category: "mobile",
        id: "mobile",
        label: "Mobile Viewport",
        status: "fail",
        score: 0,
        summary: "Missing viewport",
        evidence: {},
      },
    ],
    warnings: [],
    extractedContacts: {},
    auditedAt: "2026-01-10T10:00:00.000Z",
  };
  const scoring = scoreLead(biz, audit, DEFAULT_CONFIG);
  const leads = rankLeads([{ business: biz, audit, scoring }]);

  return {
    schemaVersion: 1,
    generatedAt: "2026-01-10T10:00:00.000Z",
    toolVersion: PINVET_VERSION,
    criteria: {},
    enabledFeatures: { outreach: false, prompts: false, schedule: false },
    summary: buildReportSummary(leads),
    leads,
  };
}

describe("Reporters (Terminal, JSON, CSV, HTML)", () => {
  it("renders clean plain-text terminal report with NO_COLOR and omits disabled modules", () => {
    const report = makeSampleReport();
    const out = renderTerminalReport(report, { color: false });
    expect(out).toContain("Audit Summary");
    expect(out).toContain("Bistro Central");
    expect(out).toContain("core audit only");
    expect(out).not.toContain("Outreach Drafts");
    expect(out).not.toContain("\x1B[");
  });

  it("serializes JSON with schemaVersion 1", () => {
    const report = makeSampleReport();
    const parsed = JSON.parse(renderJsonReport(report)) as PinVetReport;
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.leads).toHaveLength(1);
  });

  it("neutralizes CSV formula injection and obeys RFC 4180 quoting", () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(escapeCsvCell("+40 721 111 222")).toBe("'+40 721 111 222");
    expect(escapeCsvCell("Normal, Name")).toBe('"Normal, Name"');

    const report = makeSampleReport("=HYPERLINK(\"http://evil.test\",\"Click\")");
    const csv = renderCsvReport(report);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil.test"",""Click"")"`);
  });

  it("renders self-contained HTML and prevents XSS from hostile business names", () => {
    const hostile = '</script><img src=x onerror="alert(1)">';
    const report = makeSampleReport(hostile);
    const html = renderHtmlReport(report);

    expect(html).toContain("<!doctype html>");
    expect(html).toContain("id=\"pinvet-data\"");
    // Must escape </script> and <img inside embedded JSON
    expect(html).not.toContain("</script><img");
    expect(html).toContain("\\u003c/script\\u003e\\u003cimg");
  });
});
