import type { LeadReportItem, PinVetReport } from "../types.js";
import {
  createPalette,
  getTerminalWidth,
  renderBanner,
  renderKeyValue,
  renderOpportunityBadge,
  renderScoreBar,
  renderSectionHeader,
  stripAnsi,
  type ThemeOptions,
} from "../ui/theme.js";

function padVisible(str: string, width: number): string {
  const visibleLen = stripAnsi(str).length;
  if (visibleLen >= width) return str;
  return str + " ".repeat(width - visibleLen);
}

function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return `${str.slice(0, Math.max(1, max - 1))}…`;
}

function formatContactFlags(lead: LeadReportItem): string {
  const flags: string[] = [];
  if (lead.business.phone.value) flags.push("tel");
  if (lead.business.email.value) flags.push("mail");
  if (lead.business.whatsapp.value) flags.push("wa");
  return flags.length > 0 ? flags.join(",") : "none";
}

export function renderTerminalReport(
  report: PinVetReport,
  opts?: ThemeOptions & { includeBanner?: boolean },
): string {
  const p = createPalette(opts);
  const lines: string[] = [];

  if (opts?.includeBanner !== false) {
    lines.push(renderBanner(opts));
  }

  lines.push(
    renderSectionHeader(
      "Audit Summary",
      `${report.summary.totalBusinesses} businesses evaluated`,
      opts,
    ),
  );
  lines.push(
    renderKeyValue(
      "Businesses",
      `${p.bold(String(report.summary.totalBusinesses))} total (${report.summary.withWebsite} with site, ${report.summary.withoutWebsite} without site, ${report.summary.unreachable} unreachable)`,
      opts,
    ),
  );
  lines.push(
    renderKeyValue(
      "Avg Site Health",
      renderScoreBar(report.summary.avgHealthScore, 12, opts),
      opts,
    ),
  );
  lines.push(
    renderKeyValue(
      "High Opportunity",
      p.bold(p.coral(String(report.summary.highOpportunityCount))) +
        p.dim(
          `  (Medium: ${report.summary.mediumOpportunityCount}, Low: ${report.summary.lowOpportunityCount})`,
        ),
      opts,
    ),
  );

  const activeExtras = [
    report.enabledFeatures.schedule ? "schedule" : null,
    report.enabledFeatures.outreach
      ? report.enabledFeatures.llmProvider
        ? `outreach (BYOK ${report.enabledFeatures.llmProvider})`
        : "outreach (deterministic)"
      : null,
    report.enabledFeatures.prompts ? "ai-prompts" : null,
  ].filter(Boolean);

  lines.push(
    renderKeyValue(
      "Active Modules",
      activeExtras.length > 0
        ? p.mint(activeExtras.join(", "))
        : p.dim("core audit only"),
      opts,
    ),
  );

  lines.push("");
  lines.push(
    renderSectionHeader(
      "Ranked Leads",
      "Ordered by Opportunity Tier, Technical Gaps, Criteria Fit & Activity/Trust",
      opts,
    ),
  );

  if (report.leads.length === 0) {
    lines.push(p.dim("  No businesses to display."));
    return lines.join("\n");
  }

  const termWidth = getTerminalWidth(opts?.width);
  const dividerLen = Math.max(40, Math.min(94, termWidth - 4));
  const obsWidth = Math.max(12, dividerLen - 64);

  const header =
    "  " +
    [
      padVisible(p.dim("#"), 3),
      padVisible(p.dim("Business"), 20),
      padVisible(p.dim("Tier"), 8),
      padVisible(p.dim("Health"), 7),
      padVisible(p.dim("Opp"), 4),
      padVisible(p.dim("Fit"), 4),
      padVisible(p.dim("Contact"), 10),
      p.dim("Top Observation"),
    ].join(" ");
  lines.push(header);
  lines.push(p.dim("  " + "─".repeat(dividerLen)));

  for (const lead of report.leads) {
    const rankStr = padVisible(p.bold(String(lead.rank)), 3);
    const nameStr = padVisible(p.white(truncate(lead.business.name, 19)), 20);
    const tierStr = padVisible(renderOpportunityBadge(lead.scoring.opportunityTier, opts), 8);
    const healthStr = padVisible(String(lead.scoring.healthScore).padStart(3, " ") + "/100", 7);
    const oppStr = padVisible(String(lead.scoring.technicalOpportunity.score).padStart(3, " "), 4);
    const fitStr = padVisible(String(lead.scoring.criteriaFit.score).padStart(3, " "), 4);
    const contactStr = padVisible(p.dim(truncate(formatContactFlags(lead), 10)), 10);
    const topReason = truncate(
      lead.scoring.technicalOpportunity.reasons[0] ?? "All checks passed",
      obsWidth,
    );

    lines.push(
      `  ${rankStr} ${nameStr} ${tierStr} ${healthStr} ${oppStr} ${fitStr} ${contactStr} ${p.dim(topReason)}`,
    );
  }

  // Show concise optional module previews only when enabled
  if (report.enabledFeatures.schedule) {
    const topWithSchedule = report.leads.find((l) => l.schedule);
    if (topWithSchedule?.schedule) {
      const firstWin = topWithSchedule.schedule.recommendedWindows[0];
      lines.push("");
      lines.push(
        renderKeyValue(
          "Next Window (#1)",
          firstWin
            ? `${firstWin.dayLabel} ${firstWin.dateIso} ${firstWin.startLocal}–${firstWin.endLocal} (${firstWin.timezone})${firstWin.isEstimate ? " [ESTIMATE]" : ""}`
            : "No window computed",
          opts,
        ),
      );
    }
  }

  if (report.enabledFeatures.outreach) {
    lines.push(
      renderKeyValue(
        "Outreach Drafts",
        `Generated ${report.leads.filter((l) => l.outreach).length} draft(s) for human review (open HTML/JSON report to inspect & copy).`,
        opts,
      ),
    );
  }

  if (report.enabledFeatures.prompts) {
    lines.push(
      renderKeyValue(
        "AI Build Prompts",
        `Generated ${report.leads.filter((l) => l.buildPrompt).length} structured prompt(s) (open HTML/JSON report to copy).`,
        opts,
      ),
    );
  }

  lines.push("");
  return lines.join("\n");
}
