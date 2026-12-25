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
          why: "Structurarea informației, schema LocalBusiness JSON-LD și deciziile de UX cu impact mare beneficiază de raționament solid.",
          cheaperAlternative:
            "Pentru un landing page simplu de 1–3 secțiuni, un model standard/rapid (ex. Gemini Flash / Claude Haiku / GPT-4o-mini) este suficient.",
        },
        {
          phase: "implementation",
          recommendedTier: "Model rapid de coding / standard",
          exampleModels: ["Gemini Flash / Pro", "Claude Sonnet", "GPT-4o / Codex"],
          why: "Implementarea componentelor HTML/CSS/Tailwind, responsive layout și integrarea CTA-urilor este rapidă și predictibilă.",
          cheaperAlternative:
            "Folosește un model mai ieftin pentru boilerplate și unelte deterministe (`tsc`, `eslint`, formatter) pentru corectitudine.",
        },
        {
          phase: "design",
          recommendedTier: "Model multimodal cu puncte forte pe UI/design",
          exampleModels: ["Claude Sonnet", "Gemini Pro"],
          why: "Alegerea paletei, tipografiei, contrastului și ierarhiei vizuale adaptate nișei locale.",
          cheaperAlternative:
            "Poți porni de la un design system / template verificat și să verifici contrastul cu unelte deterministe (WCAG checker).",
        },
        {
          phase: "review",
          recommendedTier: "Unelte deterministe + un model secundar pentru code review",
          exampleModels: ["Lighthouse / axe / tsc (determinist)", "Orice model diferit de cel care a scris codul"],
          why: "Verificarea tehnică (HTML valid, linkuri `tel:`, JSON-LD, performanță, accesibilitate) este mai sigură și gratuită cu unelte deterministe.",
          cheaperAlternative:
            "Rulează întâi `pinvet scan --allow-private` pe preview-ul local și Lighthouse înainte să consumi tokeni pe review AI.",
        },
      ],
      skillsNote:
        "Notă transparentă: PinVet nu poate vedea, activa sau rula skill-uri din asistentul tău AI extern. Dacă mediul tău are skill-uri de UI/design, SEO sau verificare, aplică-le manual doar pe cele disponibile efectiv; altfel urmează direct pașii și checklist-ul din prompt.",
    };
  }

  return {
    recommendations: [
      {
        phase: "architecture",
        recommendedTier: "Reasoning / frontier model",
        exampleModels: ["Claude Sonnet/Opus", "Gemini Pro", "GPT-5 / o-series"],
        why: "Information architecture, LocalBusiness JSON-LD structure, and high-impact UX trade-offs benefit from stronger reasoning.",
        cheaperAlternative:
          "For a simple 1–3 section static landing page, a fast standard model (e.g. Gemini Flash / Claude Haiku / GPT-4o-mini) is sufficient.",
      },
      {
        phase: "implementation",
        recommendedTier: "Fast coding / standard model",
        exampleModels: ["Gemini Flash / Pro", "Claude Sonnet", "GPT-4o / Codex"],
        why: "Responsive layout, semantic HTML/CSS, and CTA wiring are well-defined tasks where speed and cost efficiency win.",
        cheaperAlternative:
          "Use a lower-cost model for boilerplate and rely on deterministic tools (`tsc`, linter, formatter) to catch errors.",
      },
      {
        phase: "design",
        recommendedTier: "Strong UI / multimodal model",
        exampleModels: ["Claude Sonnet", "Gemini Pro"],
        why: "Produces stronger visual hierarchy, typography pairing, and niche-appropriate aesthetics.",
        cheaperAlternative:
          "Start from a clean accessible component kit and validate contrast deterministically with WCAG tools.",
      },
      {
        phase: "review",
        recommendedTier: "Deterministic tooling + fresh-eyes review model",
        exampleModels: ["Lighthouse / axe / tsc (deterministic)", "A different model than the author model"],
        why: "Deterministic tools reliably verify links, viewport, JSON-LD, accessibility, and bundle size at zero token cost.",
        cheaperAlternative:
          "Run `pinvet scan --allow-private` on your local dev preview + Lighthouse before spending tokens on AI review.",
      },
    ],
    skillsNote:
      "Transparency note: PinVet cannot see, activate, or invoke skills inside your external AI assistant. Use only the tools or skills actually available in your environment; otherwise follow the explicit workflow and verification checklist in this prompt.",
  };
}
