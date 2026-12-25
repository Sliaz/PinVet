import type {
  AuditResult,
  BusinessRecord,
  LeadScoring,
  LlmProvider,
  OutreachDraft,
  UserProfile,
} from "../types.js";
import { buildDeterministicOutreach } from "./templates.js";
import { refineDraftWithLlm } from "./llm.js";

export interface OutreachGeneratorOptions {
  llmProvider?: LlmProvider;
  apiKey?: string;
  fetchFn?: typeof fetch;
}

export async function generateOutreachDraft(
  business: BusinessRecord,
  audit: AuditResult,
  scoring: LeadScoring,
  profile: UserProfile,
  opts?: OutreachGeneratorOptions,
): Promise<OutreachDraft> {
  const base = buildDeterministicOutreach(business, audit, scoring, profile);
  if (!opts?.llmProvider) {
    return base;
  }
  return refineDraftWithLlm(base, profile, {
    provider: opts.llmProvider,
    apiKey: opts.apiKey,
    fetchFn: opts.fetchFn,
  });
}
