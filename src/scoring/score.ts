import type {
  AuditResult,
  AuditWeights,
  BusinessRecord,
  LeadScoring,
  OpportunityTier,
  PinVetConfig,
  SearchCriteria,
} from "../types.js";

const PUBLIC_SIGNALS_NOTE =
  "Public rating & review count measure business activity and credibility for outreach prioritization (e.g. preferring established businesses over 0-review listings), not proof of technical need.";

function isFromPlacesApi(business: BusinessRecord): boolean {
  return (
    business.sourceListingUrl.source === "places_api" ||
    business.address.source === "places_api" ||
    business.website.source === "places_api" ||
    business.phone.source === "places_api"
  );
}

function scorePublicActivity(business: BusinessRecord): number | undefined {
  const rating = business.rating.value;
  const reviews = business.reviewCount.value;
  if (rating === null && reviews === null) {
    // Google Places omits rating/userRatingCount when a listing has 0 reviews.
    // Treat that as 0 activity so unreviewed listings rank below established businesses.
    return isFromPlacesApi(business) ? 0 : undefined;
  }

  // Review volume component (0..60): rewards active, established businesses; 0 reviews = 0 pts
  let volumePts = 0;
  if (reviews !== null) {
    if (reviews >= 200) volumePts = 60;
    else if (reviews >= 100) volumePts = 52;
    else if (reviews >= 50) volumePts = 44;
    else if (reviews >= 20) volumePts = 32;
    else if (reviews >= 5) volumePts = 18;
    else if (reviews >= 1) volumePts = 8;
    else volumePts = 0;
  }

  // Rating quality component (0..40): only awarded if business actually has reviews (or rating without count)
  let ratingPts = 0;
  if (rating !== null && (reviews === null || reviews > 0)) {
    if (rating >= 4.5) ratingPts = 40;
    else if (rating >= 4.0) ratingPts = 32;
    else if (rating >= 3.5) ratingPts = 22;
    else if (rating >= 3.0) ratingPts = 12;
    else ratingPts = 4;
  }

  return Math.min(100, volumePts + ratingPts);
}

function scoreTechnicalOpportunity(
  audit: AuditResult,
  config: PinVetConfig,
): {
  healthScore: number;
  opportunityScore: number;
  reasons: string[];
  missingData: string[];
  opportunityTier: OpportunityTier;
} {
  if (audit.status === "no_website") {
    return {
      healthScore: 0,
      opportunityScore: 100,
      reasons: ["No website listed on record (high foundational opportunity)."],
      missingData: ["Website URL not available in input sources."],
      opportunityTier: "high",
    };
  }

  if (audit.status === "unreachable") {
    return {
      healthScore: 0,
      opportunityScore: 95,
      reasons: [`Website could not be reached (${audit.error ?? "network error"}).`],
      missingData: ["Live HTML and TLS checks could not run while site is unreachable."],
      opportunityTier: "high",
    };
  }

  if (audit.status === "blocked_private_ip" || audit.status === "invalid_url") {
    return {
      healthScore: 0,
      opportunityScore: 0,
      reasons: [],
      missingData: [`Audit skipped: ${audit.error ?? audit.status}`],
      opportunityTier: "none",
    };
  }

  const weightKeys: Array<keyof AuditWeights> = [
    "availability",
    "ssl",
    "speed",
    "mobile",
    "localSeo",
    "cta",
  ];

  const byCategory = new Map(audit.checks.map((c) => [c.category, c]));
  let weightedHealth = 0;
  let totalWeight = 0;
  const reasons: string[] = [];
  const missingData: string[] = [];

  for (const key of weightKeys) {
    const w = config.weights[key];
    const check = byCategory.get(key);
    if (!check || check.status === "skip") {
      missingData.push(`Check "${key}" was skipped or unavailable.`);
      continue;
    }
    weightedHealth += (check.score / 100) * w;
    totalWeight += w;

    if (check.status === "fail" || check.status === "warn") {
      reasons.push(`${check.label}: ${check.summary}`);
    }
  }

  const nicheCheck = byCategory.get("niche");
  if (nicheCheck && (nicheCheck.status === "fail" || nicheCheck.status === "warn")) {
    reasons.push(`${nicheCheck.label}: ${nicheCheck.summary}`);
  }

  const availabilityCheck = byCategory.get("availability");
  const isSuspendedOrParked = Boolean(availabilityCheck?.evidence.suspendedOrParked);

  let healthScore =
    totalWeight > 0 ? Math.round((weightedHealth / totalWeight) * 100) : 0;
  if (isSuspendedOrParked) {
    healthScore = Math.min(healthScore, 10);
  }
  const opportunityScore = Math.max(0, Math.min(100, 100 - healthScore));

  if (reasons.length === 0) {
    reasons.push("All deterministic technical and conversion checks passed.");
  }

  const sslCheck = byCategory.get("ssl");
  const mobileCheck = byCategory.get("mobile");
  const ctaCheck = byCategory.get("cta");
  const hasCriticalGap =
    availabilityCheck?.status === "fail" ||
    sslCheck?.status === "fail" ||
    mobileCheck?.status === "fail" ||
    (ctaCheck !== undefined && ctaCheck.score === 0);

  let opportunityTier: OpportunityTier;
  if (healthScore < config.thresholds.highOpportunityMaxHealth || hasCriticalGap) {
    opportunityTier = "high";
  } else if (healthScore <= config.thresholds.mediumOpportunityMaxHealth) {
    opportunityTier = "medium";
  } else if (healthScore <= config.thresholds.lowOpportunityMaxHealth) {
    opportunityTier = "low";
  } else {
    opportunityTier = "none";
  }

  return {
    healthScore,
    opportunityScore,
    reasons,
    missingData,
    opportunityTier,
  };
}

function normalizeForMatch(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bbucharest\b/g, "bucuresti")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesTokens(haystackRaw: string, needleRaw: string): boolean {
  const hay = normalizeForMatch(haystackRaw);
  const needle = normalizeForMatch(needleRaw);
  if (!needle) return false;
  if (hay.includes(needle)) return true;
  const tokens = needle.split(" ").filter((t) => t.length >= 2);
  return tokens.length > 0 && tokens.every((t) => hay.includes(t));
}

function scoreCriteriaFit(
  business: BusinessRecord,
  criteria?: SearchCriteria,
): { score: number; reasons: string[]; missingData: string[] } {
  const reasons: string[] = [];
  const missingData: string[] = [];
  let earned = 0;
  let possible = 0;

  // 1. Business type / niche match (40 pts if requested)
  if (criteria?.businessType && criteria.businessType.trim()) {
    possible += 40;
    const haystack = `${business.category.value ?? ""} ${business.name}`;
    if (!business.category.value && !matchesTokens(haystack, criteria.businessType)) {
      missingData.push("Business category not provided by source.");
      earned += 15; // neutral partial credit when category metadata is absent
    } else if (matchesTokens(haystack, criteria.businessType)) {
      earned += 40;
      reasons.push(`Matches target business type "${criteria.businessType}".`);
    } else {
      reasons.push(
        `Category "${business.category.value ?? "unknown"}" does not directly match "${criteria.businessType}".`,
      );
    }
  }

  // 2. Location / area match (35 pts if requested)
  if (criteria?.location && criteria.location.trim()) {
    possible += 35;
    const locText = `${business.area.value ?? ""} ${business.address.value ?? ""}`;
    if (!business.area.value && !business.address.value) {
      missingData.push("Address/area not provided by source.");
      earned += 15;
    } else if (matchesTokens(locText, criteria.location)) {
      earned += 35;
      reasons.push(`Located in target area "${criteria.location}".`);
    } else {
      reasons.push(`Address does not mention target location "${criteria.location}".`);
    }
  }

  // 3. Direct contactability (25 pts always evaluated)
  possible += 25;
  const contactChannels: string[] = [];
  if (business.phone.value) contactChannels.push("phone");
  if (business.email.value) contactChannels.push("email");
  if (business.whatsapp.value) contactChannels.push("WhatsApp");

  if (contactChannels.length >= 2) {
    earned += 25;
    reasons.push(`Multiple public contact channels available (${contactChannels.join(", ")}).`);
  } else if (contactChannels.length === 1) {
    earned += 18;
    reasons.push(`Public contact channel available (${contactChannels[0]}).`);
  } else {
    missingData.push("No public phone, email, or WhatsApp found.");
  }

  const score = possible > 0 ? Math.round((earned / possible) * 100) : 50;
  return { score, reasons, missingData };
}

export function scoreLead(
  business: BusinessRecord,
  audit: AuditResult,
  config: PinVetConfig,
  criteria?: SearchCriteria,
): LeadScoring {
  const tech = scoreTechnicalOpportunity(audit, config);
  const fit = scoreCriteriaFit(business, criteria);
  const activityScore = scorePublicActivity(business);

  const rankScore =
    activityScore !== undefined
      ? Math.round(
          tech.opportunityScore * 0.55 + fit.score * 0.25 + activityScore * 0.2,
        )
      : Math.round(tech.opportunityScore * 0.7 + fit.score * 0.3);

  const rankExplanation =
    activityScore !== undefined
      ? [
          `Technical opportunity (${tech.opportunityScore}/100 × 55%) + Criteria fit (${fit.score}/100 × 25%) + Activity/Trust (${activityScore}/100 × 20%) = ${rankScore}/100.`,
          `Deterministic site health: ${tech.healthScore}/100 (Opportunity tier: ${tech.opportunityTier.toUpperCase()}).`,
          `Public activity/trust score: ${activityScore}/100 (rating: ${business.rating.value ?? "n/a"}, reviews: ${business.reviewCount.value ?? "n/a"}).`,
        ]
      : [
          `Technical opportunity (${tech.opportunityScore}/100 × 70%) + Criteria fit (${fit.score}/100 × 30%) = ${rankScore}/100.`,
          `Deterministic site health: ${tech.healthScore}/100 (Opportunity tier: ${tech.opportunityTier.toUpperCase()}).`,
          "Public rating/review signals were not provided by the input source.",
        ];

  return {
    technicalOpportunity: {
      score: tech.opportunityScore,
      reasons: tech.reasons,
      missingData: tech.missingData,
    },
    healthScore: tech.healthScore,
    criteriaFit: fit,
    publicSignals: {
      rating: business.rating,
      reviewCount: business.reviewCount,
      ...(activityScore !== undefined ? { activityScore } : {}),
      note: PUBLIC_SIGNALS_NOTE,
    },
    opportunityTier: tech.opportunityTier,
    rankScore,
    rankExplanation,
  };
}
