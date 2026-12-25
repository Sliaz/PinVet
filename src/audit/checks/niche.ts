import type { CheckResult } from "../../types.js";
import type { ParsedHtmlContext } from "../html.js";

interface NicheRule {
  id: string;
  label: string;
  matchBusiness: RegExp;
  signals: Array<{ name: string; pattern: RegExp }>;
}

const NICHE_RULES: NicheRule[] = [
  {
    id: "niche-restaurant",
    label: "Niche Signals (Restaurant / Cafe)",
    matchBusiness: /\b(restaurant|bistro|cafe|coffee|pizzeria|bakery|bar|pub|food|trattoria)\b/i,
    signals: [
      { name: "menu", pattern: /\b(menu|meniu|dishes|preparate)\b/i },
      { name: "table reservation", pattern: /\b(reserv|rezerv|book a table|ialoc|opentable)\b/i },
      { name: "delivery/order", pattern: /\b(order|delivery|livrare|glovo|tazz|wolt|bolt food)\b/i },
    ],
  },
  {
    id: "niche-auto",
    label: "Niche Signals (Auto Service)",
    matchBusiness: /\b(auto|service auto|garage|mechanic|car repair|vulcanizare|itp)\b/i,
    signals: [
      { name: "services list", pattern: /\b(diagnoz|revizie|itp|vulcanizare|frane|repair|maintenance)\b/i },
      { name: "quote / appointment", pattern: /\b(programar|appointment|oferta|quote|deviz)\b/i },
    ],
  },
  {
    id: "niche-clinic-salon",
    label: "Niche Signals (Clinic / Salon)",
    matchBusiness: /\b(salon|barber|beauty|dental|dentist|stomatolog|clinic|medical|cabinet|spa|vet)\b/i,
    signals: [
      { name: "pricing / services", pattern: /\b(pret|tarif|price|pricing|servicii|services|treatments)\b/i },
      { name: "online booking", pattern: /\b(programar|rezerv|book|appointment|mero|stailer|fresha|booksy)\b/i },
    ],
  },
];

export function checkNiche(
  ctx: ParsedHtmlContext,
  nicheHint?: string,
): CheckResult {
  if (!nicheHint || !nicheHint.trim()) {
    return {
      category: "niche",
      id: "niche",
      label: "Niche-Specific Signals",
      status: "skip",
      score: 100,
      summary: "Skipped (no specific niche provided)",
      evidence: { matchedRule: null },
    };
  }

  const rule = NICHE_RULES.find((r) => r.matchBusiness.test(nicheHint));
  if (!rule) {
    return {
      category: "niche",
      id: "niche",
      label: "Niche-Specific Signals",
      status: "skip",
      score: 100,
      summary: `No custom niche ruleset for "${nicheHint}"`,
      evidence: { nicheHint, matchedRule: null },
    };
  }

  const corpus = [
    ctx.title,
    ctx.bodyText,
    ...ctx.links.map((l) => `${l.text} ${l.href}`),
  ].join(" ");

  const found: string[] = [];
  const missing: string[] = [];
  for (const sig of rule.signals) {
    if (sig.pattern.test(corpus)) found.push(sig.name);
    else missing.push(sig.name);
  }

  const score = Math.round((found.length / rule.signals.length) * 100);
  const status = score >= 65 ? "pass" : score > 0 ? "warn" : "fail";
  const summary =
    missing.length === 0
      ? `Found all expected signals: ${found.join(", ")}`
      : `Found: ${found.join(", ") || "none"} • Missing: ${missing.join(", ")}`;

  return {
    category: "niche",
    id: rule.id,
    label: rule.label,
    status,
    score,
    summary,
    evidence: {
      nicheHint,
      matchedRule: rule.id,
      found,
      missing,
    },
  };
}
