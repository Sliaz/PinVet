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
  const isRoRegion =
    isRo ||
    criteria?.countryCode?.toUpperCase() === "RO" ||
    business.countryCode?.toUpperCase() === "RO";
  const { recommendations, skillsNote } = getModelRecommendations(language);

  const gaps =
    audit.status === "no_website"
      ? [
          isRo
            ? "Afacerea nu are un site web public listat — construiește un site/demo modern, credibil și orientat spre conversie locală de la zero."
            : "Business has no public website listed — build a modern, trustworthy, conversion-focused website/demo from scratch.",
        ]
      : audit.checks
          .filter((c) => c.status === "fail" || c.status === "warn")
          .map((c) => `${c.label}: ${c.summary}`);

  const verifiedContext: string[] = [
    `${isRo ? "Nume afacere" : "Business name"}: ${business.name}`,
    `${isRo ? "Categorie / nișă" : "Category / niche"}: ${business.category.value ?? criteria?.businessType ?? (isRo ? "necunoscută" : "unknown")}`,
    `${isRo ? "Adresă / zonă" : "Address / area"}: ${business.address.value ?? business.area.value ?? criteria?.location ?? (isRo ? "nespecificată" : "not provided")}`,
    `${isRo ? "Link Google Maps / sursă" : "Source listing URL"}: ${business.sourceListingUrl.value ?? (isRo ? "lipsește" : "none")}`,
    `${isRo ? "Website actual" : "Current website"}: ${business.website.value ?? (isRo ? "lipsește" : "none")}`,
    `${isRo ? "Telefon public" : "Public phone"}: ${business.phone.value ?? (isRo ? "lipsește (NU inventa — folosește [PLACEHOLDER TELEFON])" : "missing (DO NOT invent — use [PHONE PLACEHOLDER])")}`,
    `${isRo ? "Email public" : "Public email"}: ${business.email.value ?? (isRo ? "lipsește (NU inventa — folosește [PLACEHOLDER EMAIL])" : "missing (DO NOT invent — use [EMAIL PLACEHOLDER])")}`,
    `${isRo ? "Program" : "Opening hours"}: ${business.openingHours.value?.weekdayDescriptions?.join(" | ") ?? (isRo ? "lipsește (marchează clar ca [PLACEHOLDER PROGRAM])" : "missing (mark clearly as [HOURS PLACEHOLDER])")}`,
    ...(business.rating.value !== null
      ? [
          `${isRo ? "Semnale publice listare" : "Public listing signals"}: ${business.rating.value}★ (${business.reviewCount.value ?? 0} ${isRo ? "recenzii — nu inventa texte de testimoniale" : "reviews — do not fabricate testimonial quotes"})`,
        ]
      : []),
  ];

  const highImpactClarifications = isRo
    ? [
        "Care este acțiunea principală dorită de la vizitator (apel telefonic, WhatsApp, rezervare online sau formular de ofertă)?",
        "Există materiale reale de brand (logo, fotografii proprii, listă de prețuri/meniu) sau construim un demo cu placeholder-uri marcate clar?",
        "Ce instrument extern de programare/rezervare (dacă există) trebuie integrat?",
        "Vrei tracking/analytics sau Google Maps embed (caz în care activăm banner de consimțământ cookies strict opt-in) sau păstrăm site-ul 100% fără cookie-uri de tracking?",
        "Care este direcția vizuală dorită (editorial cald, minimalist premium, tehnic/industrial curat) și ce date legale ale firmei (SRL, CUI, Reg. Com.) punem ca placeholder?",
      ]
    : [
        "What is the primary visitor conversion goal (phone call, WhatsApp message, online booking, or quote form)?",
        "Are real brand assets available (logo, authentic photos, services/pricing/menu), or should we build a demo with clearly labeled placeholders?",
        "Which external booking/reservation tool (if any) needs to be linked or embedded?",
        "Will the site use analytics or third-party embeds (requiring strict opt-in cookie consent), or stay 100% cookie-free/privacy-first?",
        "What visual direction fits the niche best (warm editorial, crisp modern, trustworthy industrial), and which legal entity fields should be kept as explicit placeholders?",
      ];

  const prompt = isRo
    ? [
        `# Prompt Complet de Proiectare & Construire Site Web — ${business.name}`,
        "",
        "## 1. Context verificat (STRICT: nu inventa date lipsă)",
        ...verifiedContext.map((l) => `- ${l}`),
        `- Scor oportunitate tehnică PinVet: ${scoring.technicalOpportunity.score}/100 (Site Health: ${scoring.healthScore}/100)`,
        "",
        "## 2. Obiectiv",
        `Proiectează și construiește un site web / demo aproape de versiunea finală de producție pentru **${business.name}** — rapid, mobile-first, accesibil, conform legal și orientat spre conversie locală — rezolvând concret problemele observate:`,
        ...(gaps.length > 0
          ? gaps.map((g) => `- ${g}`)
          : ["- Îmbunătățirea clarității ofertei, vitezei, accesibilității și CTA-urilor locale."]),
        "",
        "## 3. Faza 1 — Clarificări cu impact mare (întreabă-mă ÎNAINTE să scrii cod)",
        "Pune-mi întrebări scurte DOAR pentru deciziile cu impact mare de produs, design și conformitate; deciziile tehnice uzuale ia-le autonom:",
        ...highImpactClarifications.map((q, i) => `${i + 1}. ${q}`),
        "",
        "## 4. Direcție UI/UX & Reguli stricte Anti-AI-Slop",
        "Vreau un design care arată lucrat de un studio real, NU un template generic generat de AI:",
        "- **Interzis AI Slop:** fără gradienți mov/neon generici, fără carduri supraîncărcate identice, fără icoane stock puse peste tot, fără pereți de text și fără cifre/testimoniale inventate.",
        "- **Identitate adaptată nișei:** alege o paletă reținută de 2–3 culori + 1 accent potrivit nișei reale a afacerii și un pairing tipografic intenționat (titluri cu personalitate + corp ultra-lizibil).",
        "- **Ierarhie clară above-the-fold:** propunere de valoare concretă + localizare/încredere + 1 CTA principal clar (`tel:` / WhatsApp / programare) + 1 acțiune secundară (ex. vezi servicii / locație).",
        "- **Ergonomie mobilă reală:** bară sticky pe mobil pentru apel/WhatsApp, ținte tactile >= 44×44px, layout curat pe 375px fără scroll orizontal, `prefers-reduced-motion`, contrast WCAG AA și navigare completă din tastatură.",
        "- **Micro-detalii de calitate:** stări clare de `hover` / `focus-visible`, secțiune de locație cu program real + buton direct de direcții pe Google Maps, zero layout shift (CLS = 0).",
        "",
        "## 5. Conformitate Legală, GDPR, Cookies & Transparență",
        "Include paginile și mecanismele legale necesare (notă: sunt șabloane tehnice de pornire, nu consultanță juridică — marchează datele lipsă ale firmei cu `[PLACEHOLDER]` ca să le completeze clientul):",
        "- **Politica de confidențialitate (GDPR):** pagină dedicată (`/politica-de-confidentialitate`) care explică transparent datele colectate prin formular/contact, temeiul legal, durata stocării și drepturile utilizatorului (acces, rectificare, ștergere, plângere ANSPDCP).",
        "- **Termeni și condiții:** pagină dedicată (`/termeni-si-conditii`) cu datele de identificare ale firmei (`[Denumire SRL]`, `[CUI]`, `[Nr. Reg. Com.]`, `[Sediu]`), scopul site-ului și limitarea răspunderii.",
        "- **Politica de cookies & Consimțământ (ePrivacy / GDPR):** pagină dedicată (`/politica-de-cookies`). **REGULĂ STRICTĂ:** NU încărca scripturi de analytics/marketing/tracking sau iframe-uri terțe care setează cookie-uri înainte de consimțământ explicit (Accept / Refuz la fel de vizibile, fără dark patterns). Dacă site-ul nu folosește deloc cookie-uri de tracking, menționează transparent acest lucru și folosește link/card către Google Maps în loc de iframe cu tracking pre-consimțământ.",
        ...(isRoRegion
          ? [
              "- **Conformitate România (footer):** include secțiunea de date legale `[PLACEHOLDER SRL/CUI]` și linkuri oficiale ANPC — **SAL** (Soluționarea Alternativă a Litigiilor: `https://anpc.ro/ce-este-sal/`) și **SOL** (Soluționarea Online a Litigiilor: `https://ec.europa.eu/consumers/odr`), acolo unde afacerea prestează servicii către consumatori (B2C).",
            ]
          : []),
        "- **Zero halucinații:** nu inventa niciodată CUI, recenzii false, prețuri nereale, programe sau date de contact.",
        "",
        "## 6. Cerințe Tehnice & SEO Local",
        "- Mobile-first cu `<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">` (fără `user-scalable=no`).",
        "- SEO complet: `<title>` unic, `<meta name=\"description\">`, un singur `<h1>`, canonical, OpenGraph, `robots.txt`, `sitemap.xml`, și `LocalBusiness` JSON-LD (subtipul exact, ex. `Restaurant`, `AutoRepair`, `Dentist`) strict din date verificate.",
        "- Performanță: HTML semantic, asset-uri optimizate, zero dependențe grele inutile, țintă Lighthouse >= 90 pe Performance / Accessibility / Best Practices / SEO.",
        "",
        "## 7. Workflow Ingineresc: AGENTS.md, Spec → Tichete, Skill-uri & Eficientizarea Tokenilor",
        "1. **Creează un `AGENTS.md` scurt (< 60 linii):** documentează stack-ul, structura folderelor, comenzile de verificare (`typecheck`, `lint`, `build`, `test`), regulile anti-slop și regulile legale/fără date inventate, ca fiecare pas să consume puțini tokeni.",
        "2. **Spec → Tichete verticale (5–6 tichete executabile pe rând):** după clarificările din Secțiunea 3, scrie un mini-spec concis și împarte munca în tichete clare cu criterii de „Done”:",
        "   - *Ticket 1:* Scaffold proiect + design tokens (culori, fonturi, spacing) + `AGENTS.md` (< 60 linii).",
        "   - *Ticket 2:* Header, Hero above-the-fold, CTA-uri principale + bară mobilă sticky `tel:`/WhatsApp.",
        "   - *Ticket 3:* Secțiunile de nișă (servicii / meniu / diferențiatori / FAQ / galerie cu placeholder-uri marcate clar).",
        "   - *Ticket 4:* Locație, program, formular de contact (cu checkbox GDPR) + link direcții Google Maps.",
        "   - *Ticket 5:* Pagini legale (Confidențialitate GDPR, Termeni și Condiții, Politica Cookies + consimțământ opt-in dacă există tracking + linkuri ANPC/SAL/SOL pentru RO) + SEO & `LocalBusiness` JSON-LD.",
        "   - *Ticket 6:* Polish vizual, audit de accesibilitate, verificare deterministă și review adversarial final.",
        "3. **Selecția modelelor, agenților și eficientizarea usage-ului:**",
        "   - *Arhitectură, clarificări & spec:* model de raționament / frontier.",
        "   - *Design & direcție UI/UX:* model multimodal puternic pe design (verifică vizual randarea mobil + desktop).",
        "   - *Implementare tichete:* model rapid/standard de coding (grupează citirile/editările în paralel; folosește subagenți paraleli doar pentru tichete independente).",
        "   - *Verificare & review:* rulează ÎNTÂI unelte deterministe gratuite (`tsc`, lint, build, Lighthouse, `pinvet scan --allow-private`) înainte să consumi tokeni pe review AI; apoi fă un review sceptic/adversarial pe diff și pe UI.",
        "4. **Skill-uri recomandate (strict transparent):**",
        "   - Verifică dacă mediul tău are instalate skill-uri pentru: planificare (`spec-to-tickets`), design UI/UX (`frontend-design`, `ui-ux-pro-max`, `web-design-guidelines`), verificare (`verify-before-done`) și review critic (`adversarial-review`).",
        "   - Activează și citește **DOAR** skill-urile instalate real în mediul tău; nu presupune și nu pretinde că ai acces la skill-uri care nu există. Dacă nu ai skill-uri instalate, respectă direct secțiunile 4–8 din acest prompt.",
        "",
        "## 8. Criterii obligatorii de verificare (Verify Before Done + Review Adversarial)",
        "Înainte să raportezi că site-ul este gata, verifică obligatoriu:",
        "1. `typecheck`, `lint` și production `build` trec cu 0 erori și 0 warning-uri critice; zero erori în consola browserului.",
        "2. Verificare responsive pe mobil (375px), tabletă (768px) și desktop (1440px) — zero overflow orizontal, contrast WCAG AA, focus vizibil.",
        "3. Verificare legală & privacy: toate linkurile din footer (`/politica-de-confidentialitate`, `/termeni-si-conditii`, `/politica-de-cookies`, ANPC/SAL/SOL) funcționează, placeholder-urile firmei sunt marcate clar și niciun script de tracking nu rulează înainte de consimțământ.",
        "4. Verificare tehnică & SEO: `LocalBusiness` JSON-LD valid, linkuri `tel:`/`mailto:`/WhatsApp funcționale, și re-rulare `pinvet scan --allow-private` pe serverul local de preview.",
        "5. **Review adversarial final (fresh eyes):** verifică critic dacă există urme de «AI slop», afirmații inventate, texte ne-naturale sau cod supra-complicat și repară-le înainte de predare.",
      ].join("\n")
    : [
        `# Comprehensive Website Design & Production-Grade Build Prompt — ${business.name}`,
        "",
        "## 1. Verified Context (STRICT: never invent missing facts)",
        ...verifiedContext.map((l) => `- ${l}`),
        `- PinVet Technical Opportunity: ${scoring.technicalOpportunity.score}/100 (Site Health: ${scoring.healthScore}/100)`,
        "",
        "## 2. Objective",
        `Design and build a near-production website/demo for **${business.name}** — fast, mobile-first, accessible, legally compliant, and conversion-focused — directly resolving the observed audit gaps:`,
        ...(gaps.length > 0
          ? gaps.map((g) => `- ${g}`)
          : ["- Elevate visual craft, loading speed, accessibility, and local conversion CTAs."]),
        "",
        "## 3. Phase 1 — High-Impact Clarifications (ask BEFORE coding)",
        "Ask concise questions ONLY on these high-impact product, design, and compliance choices; handle routine engineering choices autonomously:",
        ...highImpactClarifications.map((q, i) => `${i + 1}. ${q}`),
        "",
        "## 4. UI/UX Direction & Strict Anti-AI-Slop Rules",
        "This must look studio-crafted, NOT like generic AI-generated template slop:",
        "- **No AI Slop:** avoid cliché purple/neon gradients, repetitive cookie-cutter card grids, decorative stock icons everywhere, walls of filler copy, and fabricated ratings or testimonials.",
        "- **Niche-Authentic Identity:** choose a restrained 2–3 color palette + 1 purposeful accent tailored to the business's real industry, paired with intentional display + readable body typography.",
        "- **Clear Above-the-Fold Hierarchy:** concrete local value proposition + location/trust cue + 1 primary conversion CTA (`tel:` / WhatsApp / booking) + 1 secondary action.",
        "- **Mobile-First Ergonomics:** sticky mobile call/WhatsApp action bar, >= 44×44px tap targets, zero horizontal overflow at 375px, `prefers-reduced-motion`, WCAG AA contrast, full keyboard navigation.",
        "- **Craft & Polish:** crisp hover/focus-visible states, real hours + Google Maps directions CTA, zero layout shift (CLS = 0).",
        "",
        "## 5. Legal, Privacy, GDPR & Cookie Compliance",
        "Include proper legal scaffolding (note: technical starter templates, not legal advice — mark unknown company details with `[PLACEHOLDER]` for the owner to review):",
        "- **Privacy Policy (`/privacy-policy`):** clearly explain contact-form data handling, purpose/legal basis, retention, and user data rights (GDPR/CCPA).",
        "- **Terms & Conditions (`/terms`):** clear service scope, disclaimers, and company identification placeholders (`[Legal Entity]`, `[Registration ID]`, `[Address]`).",
        "- **Cookie Policy & Strict Opt-In Consent (`/cookie-policy`):** **STRICT RULE:** NEVER load non-essential analytics, marketing pixels, or third-party tracking embeds before explicit opt-in consent (equal Accept/Reject prominence, no dark patterns). If the site uses zero tracking cookies, state that transparently and use a privacy-friendly link/card to Google Maps instead of a tracking iframe.",
        ...(isRoRegion
          ? [
              "- **Romania B2C Footer Compliance:** include company ID placeholders and official ANPC consumer links (`SAL` & EU `ODR`/`SOL`) where applicable.",
            ]
          : []),
        "- **Zero Fabrication:** never invent registration numbers, testimonials, pricing, opening hours, or contact details.",
        "",
        "## 6. Technical & Local SEO Requirements",
        "- Mobile-first with `<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">` (never disable zoom).",
        "- Complete local SEO: unique `<title>`, `<meta name=\"description\">`, single `<h1>`, canonical URL, OpenGraph tags, `robots.txt`, `sitemap.xml`, and `LocalBusiness` JSON-LD (exact schema.org subtype) using verified data only.",
        "- Performance: lean semantic HTML/CSS, optimized assets, no heavy unnecessary runtime deps, targeting Lighthouse >= 90 across Performance, Accessibility, Best Practices, and SEO.",
        "",
        "## 7. Engineering Workflow: AGENTS.md, Spec-to-Tickets, Skills & Token Efficiency",
        "1. **Create a short `AGENTS.md` (< 60 lines):** document stack, folder map, verify commands (`typecheck`, `lint`, `build`, `test`), anti-slop rules, and legal/no-fabrication boundaries to keep context lean.",
        "2. **Spec → Vertical Tickets (5–6 small tickets executed one at a time):** after Section 3 clarifications, write a concise spec and execute vertical slices with clear Done criteria:",
        "   - *Ticket 1:* Project scaffold + design tokens (palette, type scale, spacing) + `AGENTS.md` (< 60 lines).",
        "   - *Ticket 2:* Header, above-the-fold Hero, primary CTAs + sticky mobile `tel:`/WhatsApp bar.",
        "   - *Ticket 3:* Niche core sections (services/menu, differentiators, FAQ, clearly labeled placeholder media).",
        "   - *Ticket 4:* Location, opening hours, contact form (with privacy notice/consent) + Google Maps directions.",
        "   - *Ticket 5:* Legal pages (Privacy Policy, Terms, Cookie Policy + opt-in consent if tracking is enabled) + Local SEO & `LocalBusiness` JSON-LD.",
        "   - *Ticket 6:* Visual polish, accessibility pass, deterministic verification, and final adversarial review.",
        "3. **Model/Agent Routing & Usage Efficiency:**",
        "   - *Architecture, clarifications & spec:* frontier/reasoning model.",
        "   - *UI/UX design direction:* strong multimodal/UI model (visually inspect mobile + desktop renders).",
        "   - *Ticket implementation:* fast/standard coding model (batch parallel reads/edits; use parallel subagents only for independent slices).",
        "   - *Verification & review:* run free deterministic tools FIRST (`tsc`, lint, build, Lighthouse, `pinvet scan --allow-private`) before spending tokens on AI review, then run a skeptical fresh-eyes review pass.",
        "4. **Recommended Skills (strictly transparent):**",
        "   - Check whether your environment actually has skills for planning (`spec-to-tickets`), UI/UX craft (`frontend-design`, `ui-ux-pro-max`, `web-design-guidelines`), verification (`verify-before-done`), and critical review (`adversarial-review`).",
        "   - Load and apply **ONLY** skills genuinely installed in your environment; never pretend to activate unavailable skills. If none are installed, follow Sections 4–8 directly.",
        "",
        "## 8. Mandatory Verification Criteria (Verify Before Done + Adversarial Review)",
        "Before reporting completion, verify all of the following:",
        "1. `typecheck`, `lint`, and production `build` succeed with zero errors; zero browser console errors.",
        "2. Responsive visual check at mobile (375px), tablet (768px), and desktop (1440px) — zero horizontal overflow, WCAG AA contrast, visible focus rings.",
        "3. Legal & privacy check: all footer legal routes work, company placeholders are clearly labeled, and zero non-essential tracking scripts fire prior to consent.",
        "4. Technical & SEO check: valid `LocalBusiness` JSON-LD, working `tel:`/`mailto:`/WhatsApp links, and re-run `pinvet scan --allow-private` on the local dev preview.",
        "5. **Final Adversarial Review (fresh eyes):** critically inspect for any AI slop, fabricated copy, awkward mobile states, or over-engineering and fix before shipping.",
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
