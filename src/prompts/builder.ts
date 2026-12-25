import type {
  AuditResult,
  BuildPrompt,
  BusinessRecord,
  LeadScoring,
  OutreachLanguage,
  SearchCriteria,
  UserProfile,
} from "../types.js";
import { getModelRecommendations } from "./recommendations.js";

export interface BuildPromptOptions {
  language?: OutreachLanguage;
  profile?: UserProfile;
}

export function generateBuildPrompt(
  business: BusinessRecord,
  audit: AuditResult,
  scoring: LeadScoring,
  criteria?: SearchCriteria,
  opts?: BuildPromptOptions,
): BuildPrompt {
  const language: OutreachLanguage = opts?.language ?? opts?.profile?.language ?? "en";
  const isRo = language === "ro";
  const { recommendations, skillsNote } = getModelRecommendations(language);

  const gaps =
    audit.status === "no_website"
      ? [
          isRo
            ? "Afacerea nu are un site web public listat — construiește un site/demo modern de la zero."
            : "Business has no public website listed — build a modern website/demo from scratch.",
        ]
      : audit.checks
          .filter((c) => c.status === "fail" || c.status === "warn")
          .map((c) => `${c.label}: ${c.summary}`);

  const verifiedContext: string[] = [
    `${isRo ? "Nume afacere" : "Business name"}: ${business.name}`,
    `${isRo ? "Categorie / nișă" : "Category / niche"}: ${business.category.value ?? criteria?.businessType ?? (isRo ? "necunoscută" : "unknown")}`,
    `${isRo ? "Adresă / zonă" : "Address / area"}: ${business.address.value ?? business.area.value ?? criteria?.location ?? (isRo ? "nespecificată" : "not provided")}`,
    `${isRo ? "Website actual" : "Current website"}: ${business.website.value ?? (isRo ? "lipsește" : "none")}`,
    `${isRo ? "Telefon public" : "Public phone"}: ${business.phone.value ?? (isRo ? "lipsește (nu inventa)" : "missing (do not invent)")}`,
    `${isRo ? "Email public" : "Public email"}: ${business.email.value ?? (isRo ? "lipsește (nu inventa)" : "missing (do not invent)")}`,
    `${isRo ? "Program" : "Opening hours"}: ${business.openingHours.value?.weekdayDescriptions?.join(" | ") ?? (isRo ? "lipsește (marchează ca placeholder)" : "missing (mark as placeholder)")}`,
  ];

  const highImpactClarifications = isRo
    ? [
        "Care este acțiunea principală dorită de la vizitator (apel telefonic, mesaj WhatsApp, rezervare online sau formular de ofertă)?",
        "Există materiale reale de brand (logo, fotografii proprii, listă de prețuri/meniu) sau construim un demo cu placeholder-uri marcate clar?",
        "Ce instrument extern de programare/rezervare (dacă există) trebuie integrat?",
        "Care sunt direcția vizuală dorită (modern minimalist, cald/local, premium) și limba principală a site-ului?",
      ]
    : [
        "What is the primary visitor conversion goal (phone call, WhatsApp message, online booking, or quote form)?",
        "Are real brand assets available (logo, photos, pricing/menu), or should we build a demo with clearly labeled placeholders?",
        "Which external booking/reservation tool (if any) needs to be linked or embedded?",
        "What visual direction (clean minimalist, warm local, premium) and primary language should the site use?",
      ];

  const prompt = isRo
    ? [
        `# Prompt de Proiectare & Construire Demo Web — ${business.name}`,
        "",
        "## 1. Context verificat (nu inventa date lipsă)",
        ...verifiedContext.map((l) => `- ${l}`),
        `- Scor oportunitate tehnică PinVet: ${scoring.technicalOpportunity.score}/100 (Health: ${scoring.healthScore}/100)`,
        "",
        "## 2. Obiectiv",
        `Proiectează și implementează un site / demo responsive, rapid și orientat spre conversie locală pentru **${business.name}**, rezolvând concret problemele observate:`,
        ...(gaps.length > 0
          ? gaps.map((g) => `- ${g}`)
          : ["- Îmbunătățirea clarității ofertei, vitezei și CTA-urilor locale."]),
        "",
        "## 3. Clarificări cu impact mare (întreabă-mă ÎNAINTE să scrii cod)",
        "Cere clarificări scurte doar pentru aceste decizii de produs/design, apoi gestionează autonom detaliile uzuale de implementare:",
        ...highImpactClarifications.map((q, i) => `${i + 1}. ${q}`),
        "",
        "## 4. Cerințe funcționale & tehnice",
        "- Mobile-first cu `<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">` (fără `user-scalable=no`).",
        "- SEO local curat: `<title>`, `<meta name=\"description\">`, un singur `<h1>`, canonical, și JSON-LD `LocalBusiness` (subtipul potrivit) folosind doar date reale sau placeholder-uri marcate explicit.",
        "- CTA-uri clare above-the-fold: link `tel:`, WhatsApp (dacă se aplică) și buton de programare/contact.",
        "- Performanță: HTML/CSS curat, imagini optimizate, zero dependențe grele inutile.",
        "",
        "## 5. Constrângeri",
        "- Nu inventa recenzii, testimoniale, prețuri, programe sau date de contact care nu au fost furnizate.",
        "- Păstrează codul modular, accesibil (contrast WCAG AA, etichete semantice) și ușor de întreținut.",
        "",
        "## 6. Workflow eficient, AGENTS.md, Skill-uri & Selecția Modelelor/Agenților",
        "- **AGENTS.md scurt (< 60 linii):** creează la început un `AGENTS.md` concis cu arhitectura, comenzile de verificare (`typecheck`, `build`, `test`) și regulile de siguranță, ca sesiunile viitoare să consume puțini tokeni.",
        "- **Spec → Tichete mici:** după clarificările din secțiunea 3, scrie un mini-spec și împarte implementarea în 3–6 tichete verticale (layout + hero, servicii/prețuri, contact/hartă/CTA, SEO/JSON-LD, verificare finală) executate pe rând.",
        "- **Eficientizare tokeni & selecția modelelor/agenților:**",
        "  - *Arhitectură, spec & decizii UX:* model de raționament / frontier.",
        "  - *Implementare componente & styling:* model rapid/standard de coding (sau subagenți paraleli pe secțiuni independente).",
        "  - *Design & ierarhie vizuală:* model puternic pe UI/multimodal.",
        "  - *Verificare finală:* prioritate la unelte deterministe gratuite (`tsc`, build, Lighthouse, `pinvet scan --allow-private` pe preview-ul local) + review cu un model diferit.",
        "- **Skill-uri (transparent):** verifică ce skill-uri ai instalate efectiv în mediul tău (ex. `spec-to-tickets`, `verify-before-done`, `adversarial-review`, skill-uri de UI/design) și folosește-le DOAR pe cele disponibile real; nu presupune și nu pretinde că ai acces la skill-uri inexistente.",
        "",
        "## 7. Criterii de verificare înainte de finalizare",
        "1. Build & typecheck curat, zero erori în consolă.",
        "2. Testare vizuală mobil (375px) + desktop (1440px), contrast WCAG AA.",
        "3. Validare `LocalBusiness` JSON-LD și linkuri clickable `tel:` / WhatsApp / Google Maps.",
        "4. Re-rulare `pinvet scan --allow-private` pe serverul local de preview pentru a confirma scorul tehnic.",
      ].join("\n")
    : [
        `# Website Design & Demo Build Prompt — ${business.name}`,
        "",
        "## 1. Verified Context (do not invent missing facts)",
        ...verifiedContext.map((l) => `- ${l}`),
        `- PinVet Technical Opportunity: ${scoring.technicalOpportunity.score}/100 (Health: ${scoring.healthScore}/100)`,
        "",
        "## 2. Objective",
        `Design and build a fast, mobile-first, conversion-focused website/demo for **${business.name}** that directly fixes the observed audit gaps:`,
        ...(gaps.length > 0
          ? gaps.map((g) => `- ${g}`)
          : ["- Elevate visual clarity, loading speed, and local conversion CTAs."]),
        "",
        "## 3. High-Impact Clarifications (ask BEFORE coding)",
        "Ask concise clarifying questions only on these high-impact product/design decisions; handle routine implementation details autonomously:",
        ...highImpactClarifications.map((q, i) => `${i + 1}. ${q}`),
        "",
        "## 4. Functional & Technical Requirements",
        "- Mobile-first responsive layout with `<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">` (never disable zoom).",
        "- Solid local SEO: unique `<title>`, `<meta name=\"description\">`, single `<h1>`, canonical URL, and `LocalBusiness` JSON-LD (exact subtype) using only real or clearly labeled placeholder data.",
        "- Clear above-the-fold CTAs: clickable `tel:`, WhatsApp (where relevant), and booking/contact action.",
        "- Fast loading: lean HTML/CSS, optimized assets, no heavy unnecessary runtime dependencies.",
        "",
        "## 5. Constraints",
        "- Never fabricate reviews, testimonials, prices, opening hours, or contact details.",
        "- Maintain clean semantic HTML, WCAG AA contrast, and maintainable modular code.",
        "",
        "## 6. Efficient Workflow, AGENTS.md, Skills & Model/Agent Routing",
        "- **Short AGENTS.md (< 60 lines):** create a concise `AGENTS.md` upfront with architecture, verify commands, and rules to keep context lean.",
        "- **Spec → Small Tickets:** after Section 3 clarifications, write a short spec and execute 3–6 vertical tickets one at a time.",
        "- **Token & Model/Agent Efficiency:**",
        "  - *Architecture & planning:* frontier/reasoning model.",
        "  - *Component & layout implementation:* fast/standard coding model (or parallel subagents for independent sections).",
        "  - *UI/design polish:* strong UI/multimodal model.",
        "  - *Verification:* run deterministic tools first (`tsc`, build, Lighthouse, `pinvet scan --allow-private` on local preview) before spending tokens on AI review.",
        "- **Skills (transparent):** check which skills are actually available in your environment (e.g. `spec-to-tickets`, `verify-before-done`, `adversarial-review`, UI/design skills) and use ONLY installed ones — never claim to invoke unavailable skills.",
        "",
        "## 7. Verification Criteria",
        "1. Clean typecheck and production build, zero console errors.",
        "2. Mobile (375px) + desktop (1440px) responsive check and WCAG AA contrast.",
        "3. Valid `LocalBusiness` JSON-LD and clickable `tel:` / WhatsApp / Maps CTAs.",
        "4. Re-run `pinvet scan --allow-private` against the local preview to verify technical score.",
      ].join("\n");

  return {
    title: isRo
      ? `Prompt AI Build/Demo — ${business.name}`
      : `AI Build/Demo Prompt — ${business.name}`,
    language,
    prompt,
    highImpactClarifications,
    modelRecommendations: recommendations,
    skillsNote,
  };
}
