export const PINVET_VERSION = "0.1.0";

export type FieldSource =
  | "csv_input"
  | "cli_url"
  | "places_api"
  | "website_html"
  | "website_contact_page"
  | "website_jsonld"
  | "missing";

export interface ProvenancedValue<T> {
  value: T | null;
  source: FieldSource;
  collectedAt?: string;
  note?: string;
}

export interface OpeningHoursPeriod {
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  dayOfWeek: number;
  /** 24h HH:MM format */
  open: string;
  /** 24h HH:MM format */
  close: string;
}

export interface OpeningHoursData {
  periods: OpeningHoursPeriod[];
  weekdayDescriptions?: string[];
  raw?: string[];
}

export interface BusinessRecord {
  id: string;
  name: string;
  category: ProvenancedValue<string>;
  address: ProvenancedValue<string>;
  area: ProvenancedValue<string>;
  countryCode?: string;
  timezone?: string;
  website: ProvenancedValue<string>;
  sourceListingUrl: ProvenancedValue<string>;
  phone: ProvenancedValue<string>;
  email: ProvenancedValue<string>;
  whatsapp: ProvenancedValue<string>;
  openingHours: ProvenancedValue<OpeningHoursData>;
  rating: ProvenancedValue<number>;
  reviewCount: ProvenancedValue<number>;
}

export type CheckCategory =
  | "availability"
  | "ssl"
  | "speed"
  | "mobile"
  | "localSeo"
  | "cta"
  | "niche";

export type CheckStatus = "pass" | "warn" | "fail" | "skip";

export interface CheckResult {
  category: CheckCategory;
  id: string;
  label: string;
  status: CheckStatus;
  /** Normalized 0..100 score for this category */
  score: number;
  summary: string;
  evidence: Record<string, unknown>;
}

export type AuditStatus =
  | "ok"
  | "no_website"
  | "unreachable"
  | "blocked_private_ip"
  | "invalid_url";

export interface ExtractedContacts {
  phone?: ProvenancedValue<string>;
  email?: ProvenancedValue<string>;
  whatsapp?: ProvenancedValue<string>;
  openingHours?: ProvenancedValue<OpeningHoursData>;
  contactPageUrl?: string;
}

export interface AuditResult {
  status: AuditStatus;
  requestedUrl?: string;
  finalUrl?: string;
  httpStatus?: number;
  redirectChain: string[];
  ttfbMs?: number;
  totalMs?: number;
  htmlBytes?: number;
  checks: CheckResult[];
  warnings: string[];
  extractedContacts: ExtractedContacts;
  error?: string;
  auditedAt: string;
}

export interface DimensionScore {
  /** 0..100 */
  score: number;
  reasons: string[];
  missingData: string[];
}

export interface PublicSignals {
  rating: ProvenancedValue<number>;
  reviewCount: ProvenancedValue<number>;
  /** 0..100 activity/credibility score when rating or review data is present */
  activityScore?: number;
  note: string;
}

export type OpportunityTier = "high" | "medium" | "low" | "none";

export interface LeadScoring {
  /** Higher = more actionable website/conversion gaps to improve */
  technicalOpportunity: DimensionScore;
  /** 0..100 overall deterministic site health (inverse reference) */
  healthScore: number;
  /** Higher = closer match to user's search criteria */
  criteriaFit: DimensionScore;
  /** Transparent public listing signals, never treated as proof of service need */
  publicSignals: PublicSignals;
  opportunityTier: OpportunityTier;
  /** Composite transparent rank score used for ordering */
  rankScore: number;
  rankExplanation: string[];
}

export interface ContactWindow {
  dayLabel: string;
  dateIso: string;
  startLocal: string;
  endLocal: string;
  timezone: string;
  reason: string;
  isEstimate: boolean;
}

export interface ContactSchedule {
  recommendedWindows: ContactWindow[];
  avoidedHolidays: Array<{ date: string; name: string }>;
  hoursSource: FieldSource;
  holidaySource: string;
  isEstimate: boolean;
  disclaimer: string;
}

export type OutreachLanguage = "en" | "ro";
export type LlmProvider = "openai" | "gemini" | "anthropic";

export interface UserProfile {
  name?: string;
  role: string;
  experienceLevel: string;
  projects: string[];
  services: string[];
  goal: string;
  offerSummary?: string;
  tone: "friendly" | "professional" | "direct" | "consultative";
  length: "short" | "medium" | "detailed";
  channel: "email" | "whatsapp" | "phone" | "instagram" | "linkedin";
  language: OutreachLanguage;
  exclusions: string[];
}

export interface OutreachDraft {
  subject?: string;
  body: string;
  channel: UserProfile["channel"];
  language: OutreachLanguage;
  groundedFacts: string[];
  missingInfoPrompts: string[];
  isConservative: boolean;
  generatedBy: "deterministic" | "llm";
  llmProvider?: LlmProvider;
  disclaimer: string;
}

export interface ModelRecommendation {
  phase: "architecture" | "implementation" | "design" | "review";
  recommendedTier: string;
  exampleModels: string[];
  why: string;
  cheaperAlternative: string;
}

export interface BuildPrompt {
  title: string;
  language: OutreachLanguage;
  prompt: string;
  highImpactClarifications: string[];
  modelRecommendations: ModelRecommendation[];
  skillsNote: string;
}

export interface SearchCriteria {
  businessType?: string;
  location?: string;
  radiusKm?: number;
  countryCode?: string;
  timezone?: string;
  onlyWithoutWebsite?: boolean;
  onlyWithWebsite?: boolean;
}

export interface OptionalFeatures {
  outreach: boolean;
  prompts: boolean;
  schedule: boolean;
  llmProvider?: LlmProvider;
}

export interface AuditWeights {
  availability: number;
  ssl: number;
  speed: number;
  mobile: number;
  localSeo: number;
  cta: number;
}

export interface PinVetConfig {
  weights: AuditWeights;
  thresholds: {
    ttfbPassMs: number;
    ttfbWarnMs: number;
    maxHtmlBytes: number;
    sslWarnDays: number;
    sslFailDays: number;
    highOpportunityMaxHealth: number;
    mediumOpportunityMaxHealth: number;
    lowOpportunityMaxHealth: number;
  };
  bookingDomains: string[];
  concurrency: number;
  timeoutMs: number;
  maxRedirects: number;
  maxHtmlBytes: number;
  allowPrivate: boolean;
  defaultCountryCode?: string;
  defaultTimezone?: string;
}

export interface LeadReportItem {
  rank: number;
  business: BusinessRecord;
  audit: AuditResult;
  scoring: LeadScoring;
  schedule?: ContactSchedule;
  outreach?: OutreachDraft;
  buildPrompt?: BuildPrompt;
}

export interface ReportSummary {
  totalBusinesses: number;
  withWebsite: number;
  withoutWebsite: number;
  unreachable: number;
  avgHealthScore: number;
  avgTechnicalOpportunity: number;
  highOpportunityCount: number;
  mediumOpportunityCount: number;
  lowOpportunityCount: number;
}

export interface PinVetReport {
  schemaVersion: 1;
  generatedAt: string;
  toolVersion: string;
  criteria: SearchCriteria;
  enabledFeatures: OptionalFeatures;
  summary: ReportSummary;
  leads: LeadReportItem[];
}
