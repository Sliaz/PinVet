import type { LlmProvider, OutreachDraft, UserProfile } from "../types.js";

export interface LlmRefineOptions {
  provider: LlmProvider;
  apiKey?: string;
  fetchFn?: typeof fetch;
}

const ENV_KEY_BY_PROVIDER: Record<LlmProvider, string> = {
  openai: "OPENAI_API_KEY",
  gemini: "GEMINI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
};

function buildGroundingPrompt(draft: OutreachDraft, profile: UserProfile): string {
  return [
    "You are editing a local-business outreach draft for human review.",
    `Language: ${profile.language === "ro" ? "Romanian" : "English"}.`,
    `Tone: ${profile.tone}. Length: ${profile.length}. Channel: ${profile.channel}.`,
    "STRICT RULES:",
    "1. Use ONLY the verified facts below. NEVER invent experience, results, metrics, partnerships, or promises.",
    `2. Never mention these excluded items: ${profile.exclusions.join(", ") || "none"}.`,
    "3. Keep it natural, polite, and concise. Output ONLY the refined message body (plain text, no markdown fences).",
    "",
    "Verified facts:",
    ...draft.groundedFacts.map((f) => `- ${f}`),
    "",
    "Base draft:",
    draft.body,
  ].join("\n");
}

export async function refineDraftWithLlm(
  draft: OutreachDraft,
  profile: UserProfile,
  opts: LlmRefineOptions,
): Promise<OutreachDraft> {
  const envVar = ENV_KEY_BY_PROVIDER[opts.provider];
  const apiKey = (opts.apiKey ?? process.env[envVar] ?? "").trim();
  if (!apiKey) {
    return {
      ...draft,
      disclaimer: `${draft.disclaimer} (BYOK LLM "${opts.provider}" skipped: ${envVar} is not set; kept deterministic draft.)`,
    };
  }

  const fetchFn = opts.fetchFn ?? fetch;
  const prompt = buildGroundingPrompt(draft, profile);

  try {
    let refinedText = "";

    if (opts.provider === "openai") {
      const res = await fetchFn("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.3,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      refinedText = json.choices?.[0]?.message?.content?.trim() ?? "";
    } else if (opts.provider === "gemini") {
      const url =
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";
      const res = await fetchFn(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      refinedText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
    } else {
      const res = await fetchFn("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-3-5-haiku-latest",
          max_tokens: 600,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        content?: Array<{ text?: string }>;
      };
      refinedText = json.content?.[0]?.text?.trim() ?? "";
    }

    if (!refinedText) {
      throw new Error("Empty LLM response");
    }

    return {
      ...draft,
      body: refinedText,
      generatedBy: "llm",
      llmProvider: opts.provider,
      disclaimer: `${draft.disclaimer} Refined via opt-in BYOK LLM (${opts.provider}) — verify grounding before sending.`,
    };
  } catch (err) {
    // Never leak API key in fallback message
    const reason = err instanceof Error ? err.message : "request error";
    return {
      ...draft,
      disclaimer: `${draft.disclaimer} (BYOK LLM "${opts.provider}" failed: ${reason}; kept deterministic draft.)`,
    };
  }
}
