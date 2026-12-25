import type { ModelRecommendation, OutreachLanguage } from "../types.js";

export function getModelRecommendations(
  language: OutreachLanguage,
): { recommendations: ModelRecommendation[]; skillsNote: string } {
  if (language === "ro") {
    return {
      recommendations: [
        {
          phase: "architecture",
          recommendedTier: "Model de raționament / frontier",
          exampleModels: ["Claude Sonnet/Opus", "Gemini Pro", "GPT-5 / o-series"],
          why: "Clarificările de produs, structura Spec → Tichete, AGENTS.md, schema LocalBusiness JSON-LD și conformitatea GDPR/cookies cer raționament solid.",
          cheaperAlternative:
            "Pentru un landing page simplu de 1–3 secțiuni, un model standard/rapid (ex. Gemini Flash / Claude Haiku / GPT-4o-mini) este suficient.",
        },
        {
          phase: "design",
          recommendedTier: "Model multimodal puternic pe UI/UX & estetică",
          exampleModels: ["Claude Sonnet/Opus", "Gemini Pro"],
          why: "Evită aspectul generic de «AI slop»: alege o paletă coerentă pentru nișa afacerii, pairing tipografic real, spațiere editorială și ergonomie mobilă.",
          cheaperAlternative:
            "Pornește de la un design system verificat cu tokens clari și verifică contrastul determinist (WCAG AA checker).",
        },
        {
          phase: "implementation",
          recommendedTier: "Model rapid de coding / standard (sau subagenți paraleli)",
          exampleModels: ["Gemini Flash / Pro", "Claude Sonnet", "GPT-4o / Codex"],
          why: "Implementarea tichetelor verticale (secțiuni independente, pagini legale, componente responsive, CTA-uri) e rapidă, predictibilă și eficientă ca cost.",
          cheaperAlternative:
            "Folosește un model mai ieftin pe tichetele de boilerplate și bazează-te pe unelte deterministe (`tsc`, linter, build) pentru corectitudine.",
        },
        {
          phase: "review",
          recommendedTier: "Unelte deterministe + review adversarial cu un model diferit",
          exampleModels: [
            "tsc / build / Lighthouse / axe / pinvet scan (determinist)",
            "Un model diferit de cel care a scris codul",
          ],
          why: "Prinde gratuit erorile tehnice (linkuri, JSON-LD, performanță, cookie-uri pre-consimțământ) și apoi face un review critic anti-slop înainte de livrare.",
          cheaperAlternative:
            "Rulează întâi `pinvet scan --allow-private` pe preview-ul local și Lighthouse înainte să consumi tokeni pe review AI.",
        },
      ],
      skillsNote:
        "Notă transparentă despre skill-uri: PinVet nu poate vedea, instala sau activa skill-uri din asistentul tău AI extern. Dacă mediul tău are instalate skill-uri precum `spec-to-tickets`, `frontend-design` / `ui-ux-pro-max` / `web-design-guidelines`, `verify-before-done` sau `adversarial-review`, activează-le DOAR pe cele disponibile efectiv; altfel, regulile detaliate din acest prompt suplinesc întregul flux.",
    };
  }

  return {
    recommendations: [
      {
        phase: "architecture",
        recommendedTier: "Reasoning / frontier model",
        exampleModels: ["Claude Sonnet/Opus", "Gemini Pro", "GPT-5 / o-series"],
        why: "High-impact clarifications, Spec-to-Tickets breakdown, AGENTS.md, LocalBusiness JSON-LD, and GDPR/cookie compliance benefit from strong reasoning.",
        cheaperAlternative:
          "For a simple 1–3 section static landing page, a fast standard model (e.g. Gemini Flash / Claude Haiku / GPT-4o-mini) is sufficient.",
      },
      {
        phase: "design",
        recommendedTier: "Strong UI / multimodal design model",
        exampleModels: ["Claude Sonnet/Opus", "Gemini Pro"],
        why: "Avoids generic 'AI slop' templates: produces niche-appropriate typography, restrained color systems, clear visual hierarchy, and mobile ergonomics.",
        cheaperAlternative:
          "Start from an accessible token-driven component kit and validate contrast deterministically with WCAG checkers.",
      },
      {
        phase: "implementation",
        recommendedTier: "Fast coding / standard model (or parallel subagents)",
        exampleModels: ["Gemini Flash / Pro", "Claude Sonnet", "GPT-4o / Codex"],
        why: "Executing vertical tickets (independent sections, legal pages, responsive layout, CTAs) is fast and cost-effective once the spec is locked.",
        cheaperAlternative:
          "Use a lower-cost model for boilerplate tickets and rely on deterministic tools (`tsc`, linter, formatter, build) for correctness.",
      },
      {
        phase: "review",
        recommendedTier: "Deterministic tooling + fresh-eyes adversarial review",
        exampleModels: [
          "tsc / build / Lighthouse / axe / pinvet scan (deterministic)",
          "A different model than the author model",
        ],
        why: "Catches technical regressions (links, JSON-LD, performance, pre-consent cookies) at zero token cost, then catches visual slop & edge cases via skeptical review.",
        cheaperAlternative:
          "Run `pinvet scan --allow-private` against your local dev preview + Lighthouse before spending tokens on AI review.",
      },
    ],
    skillsNote:
      "Transparency note on skills: PinVet cannot inspect, install, or activate skills inside your external AI assistant. If your environment actually has skills such as `spec-to-tickets`, `frontend-design` / `ui-ux-pro-max` / `web-design-guidelines`, `verify-before-done`, or `adversarial-review`, use ONLY the ones genuinely available; otherwise follow the explicit anti-slop, legal, and verification sections built into this prompt.",
  };
}
