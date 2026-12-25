import type { PinVetReport } from "../types.js";

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  let str = String(raw);
  if (typeof raw === "string" && FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function renderCsvReport(report: PinVetReport): string {
  const headers = [
    "rank",
    "name",
    "category",
    "website",
    "website_source",
    "audit_status",
    "opportunity_tier",
    "rank_score",
    "technical_opportunity",
    "health_score",
    "criteria_fit",
    "rating",
    "review_count",
    "phone",
    "phone_source",
    "email",
    "email_source",
    "whatsapp",
    "next_contact_window",
    "top_reasons",
  ];

  const rows: string[] = [headers.join(",")];

  for (const lead of report.leads) {
    const win = lead.schedule?.recommendedWindows[0];
    const windowStr = win
      ? `${win.dayLabel} ${win.dateIso} ${win.startLocal}-${win.endLocal} (${win.timezone})${win.isEstimate ? " [ESTIMATE]" : ""}`
      : "";

    const values: Array<string | number | null> = [
      lead.rank,
      lead.business.name,
      lead.business.category.value,
      lead.business.website.value,
      lead.business.website.source,
      lead.audit.status,
      lead.scoring.opportunityTier,
      lead.scoring.rankScore,
      lead.scoring.technicalOpportunity.score,
      lead.scoring.healthScore,
      lead.scoring.criteriaFit.score,
      lead.business.rating.value,
      lead.business.reviewCount.value,
      lead.business.phone.value,
      lead.business.phone.source,
      lead.business.email.value,
      lead.business.email.source,
      lead.business.whatsapp.value,
      windowStr,
      lead.scoring.technicalOpportunity.reasons.slice(0, 3).join(" | "),
    ];

    rows.push(values.map(escapeCsvCell).join(","));
  }

  return `${rows.join("\r\n")}\r\n`;
}
