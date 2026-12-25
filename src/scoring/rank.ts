import type { LeadReportItem, OpportunityTier, ReportSummary } from "../types.js";

const TIER_PRIORITY: Record<OpportunityTier, number> = {
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};

export function rankLeads(
  items: Array<Omit<LeadReportItem, "rank">>,
): LeadReportItem[] {
  const sorted = [...items].sort((a, b) => {
    const tierDiff =
      TIER_PRIORITY[b.scoring.opportunityTier] -
      TIER_PRIORITY[a.scoring.opportunityTier];
    if (tierDiff !== 0) {
      return tierDiff;
    }
    if (b.scoring.rankScore !== a.scoring.rankScore) {
      return b.scoring.rankScore - a.scoring.rankScore;
    }
    if (
      b.scoring.technicalOpportunity.score !==
      a.scoring.technicalOpportunity.score
    ) {
      return (
        b.scoring.technicalOpportunity.score -
        a.scoring.technicalOpportunity.score
      );
    }
    if (b.scoring.criteriaFit.score !== a.scoring.criteriaFit.score) {
      return b.scoring.criteriaFit.score - a.scoring.criteriaFit.score;
    }
    return a.business.name.localeCompare(b.business.name);
  });

  return sorted.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

export function buildReportSummary(leads: LeadReportItem[]): ReportSummary {
  const totalBusinesses = leads.length;
  const withoutWebsite = leads.filter(
    (l) => l.audit.status === "no_website",
  ).length;
  const unreachable = leads.filter(
    (l) => l.audit.status === "unreachable",
  ).length;
  const withWebsite = totalBusinesses - withoutWebsite;

  const avgHealthScore =
    totalBusinesses > 0
      ? Math.round(
          leads.reduce((acc, l) => acc + l.scoring.healthScore, 0) /
            totalBusinesses,
        )
      : 0;

  const avgTechnicalOpportunity =
    totalBusinesses > 0
      ? Math.round(
          leads.reduce(
            (acc, l) => acc + l.scoring.technicalOpportunity.score,
            0,
          ) / totalBusinesses,
        )
      : 0;

  return {
    totalBusinesses,
    withWebsite,
    withoutWebsite,
    unreachable,
    avgHealthScore,
    avgTechnicalOpportunity,
    highOpportunityCount: leads.filter(
      (l) => l.scoring.opportunityTier === "high",
    ).length,
    mediumOpportunityCount: leads.filter(
      (l) => l.scoring.opportunityTier === "medium",
    ).length,
    lowOpportunityCount: leads.filter(
      (l) => l.scoring.opportunityTier === "low",
    ).length,
  };
}
