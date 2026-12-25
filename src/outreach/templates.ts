import type {
  AuditResult,
  BusinessRecord,
  CheckResult,
  LeadScoring,
  OutreachDraft,
  UserProfile,
} from "../types.js";

function humanizeCheckRo(check: CheckResult): string | null {
  switch (check.category) {
    case "ssl":
      return "site-ul apare ca «Nesecurizat» (fără HTTPS) în browser, ceea ce îi poate face pe unii clienți să iasă de pe pagină";
    case "availability":
      if (check.evidence.suspendedOrParked) {
        return "site-ul apare momentan ca suspendat sau expirat când încerci să intri pe el";
      }
      if (check.summary.toLowerCase().includes("https")) {
        return "adresa site-ului nu redirecționează automat către varianta securizată (HTTPS)";
      }
      return "site-ul încarcă greu sau dă erori la accesare";
    case "mobile":
      return "pagina nu este adaptată bine pentru telefon, de unde intră majoritatea clienților locali";
    case "cta":
      return "lipsește un buton rapid de apelare sau WhatsApp/programare direct de pe telefon";
    case "localSeo":
      return "informațiile de bază pentru Google (titlu, descriere, date de contact structurate) pot fi îmbunătățite ca să vă găsească mai ușor clienții din zonă";
    case "speed":
      return "site-ul se încarcă puțin greu, mai ales pe date mobile";
    case "niche":
      return "lipsesc câteva secțiuni utile pe care clienții le caută rapid (servicii, prețuri orientative sau programare)";
    default:
      return null;
  }
}

function humanizeCheckEn(check: CheckResult): string | null {
  switch (check.category) {
    case "ssl":
      return "the website shows a 'Not Secure' warning in browsers (missing HTTPS)";
    case "availability":
      if (check.evidence.suspendedOrParked) {
        return "the website currently displays a suspended or expired hosting page when visitors open it";
      }
      if (check.summary.toLowerCase().includes("https")) {
        return "the site does not redirect visitors to a secure HTTPS connection";
      }
      return "the website returned errors or slow redirects when loading";
    case "mobile":
      return "the layout isn't optimized for mobile phones, where most local customers browse";
    case "cta":
      return "it's missing a quick tap-to-call, WhatsApp, or booking button on mobile";
    case "localSeo":
      return "the basic Google search info (page title, description, and business details) could be improved so local customers find you more easily";
    case "speed":
      return "the page loads a bit slowly, especially on mobile connections";
    case "niche":
      return "a few key details customers usually look for (clear services, pricing, or booking) are hard to spot";
    default:
      return null;
  }
}

function collectHumanIssues(audit: AuditResult, isRo: boolean): string[] {
  if (audit.status === "no_website") {
    return [
      isRo
        ? "nu aveți încă un site propriu unde clienții să vadă rapid serviciile, programul și să vă contacteze dintr-un click"
        : "you don't have a dedicated website yet where customers can quickly see your services, hours, and contact you in one tap",
    ];
  }
  if (audit.status === "unreachable") {
    return [
      isRo
        ? "site-ul listat pe Google nu a putut fi deschis când am încercat să intru pe el"
        : "the website listed online couldn't be opened when I checked it",
    ];
  }

  const seen = new Set<string>();
  const issues: string[] = [];
  for (const check of audit.checks) {
    if (check.status !== "fail" && check.status !== "warn") continue;
    // Avoid duplicating HTTPS issue across availability + ssl
    if (check.category === "availability" && check.summary.toLowerCase().includes("https")) {
      const hasSslFail = audit.checks.some(
        (c) => c.category === "ssl" && (c.status === "fail" || c.status === "warn"),
      );
      if (hasSslFail) continue;
    }
    const text = isRo ? humanizeCheckRo(check) : humanizeCheckEn(check);
    if (text && !seen.has(text)) {
      seen.add(text);
      issues.push(text);
    }
    if (issues.length >= 2) break;
  }
  return issues;
}

function formatHumanName(raw?: string): string {
  if (!raw || !raw.trim()) return "";
  return raw
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function formatFirstName(raw?: string): string {
  const full = formatHumanName(raw);
  if (!full) return "";
  const parts = full.split(" ");
  // If user typed "patrasescu alexandru" or "Alexandru Popescu", prefer a natural short sign-off
  return parts.length >= 2 ? parts[parts.length - 1]! : parts[0]!;
}

function normalizeGoalForLanguage(goal: string, isRo: boolean): string {
  if (!isRo) return goal;
  const lower = goal.trim().toLowerCase();
  if (
    lower === "share a concrete improvement idea and offer a short intro chat" ||
    lower === "share a few concrete observations and offer a quick intro chat"
  ) {
    return "să vă arăt o idee scurtă de demo și să vedem dacă v-ar fi util";
  }
  return goal;
}

function normalizeServicesForLanguage(services: string[], isRo: boolean): string {
  if (!isRo) return services.slice(0, 2).join(" and ");
  const mapped = services.slice(0, 2).map((s) => {
    const l = s.trim().toLowerCase();
    if (l === "responsive website redesign") return "site-uri moderne adaptate pentru telefon";
    if (l === "local seo basics") return "vizibilitate mai bună pe Google";
    if (l === "website improvements") return "îmbunătățirea site-urilor locale";
    if (l === "mobile ux & local seo") return "optimizare pentru telefon și Google";
    return s.trim();
  });
  return mapped.join(" și ");
}

function buildRatingCompliment(business: BusinessRecord, isRo: boolean): string {
  const r = business.rating.value;
  const c = business.reviewCount.value;
  if (r !== null && r >= 4.2 && c !== null && c >= 20) {
    return isRo
      ? ` Am văzut pe Google Maps că aveți recenzii foarte bune (${r}★ din ${c} de păreri)`
      : ` I saw on Google Maps that you have great customer reviews (${r}★ across ${c} reviews)`;
  }
  return "";
}

function filterExclusions(text: string, exclusions: string[]): string {
  let result = text;
  for (const ex of exclusions) {
    const trimmed = ex.trim();
    if (!trimmed) continue;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(escaped, "gi"), "").replace(/\s{2,}/g, " ");
  }
  return result.trim();
}

export function buildDeterministicOutreach(
  business: BusinessRecord,
  audit: AuditResult,
  _scoring: LeadScoring,
  profile: UserProfile,
): OutreachDraft {
  const isRo = profile.language === "ro";
  const isCasualChannel =
    profile.channel === "whatsapp" || profile.channel === "instagram";
  const issues = collectHumanIssues(audit, isRo);

  const groundedFacts: string[] = [
    `Business: ${business.name}`,
    ...(business.website.value
      ? [`Website: ${business.website.value}`]
      : ["Website: none on record"]),
    ...(business.rating.value !== null
      ? [
          `Public rating: ${business.rating.value} (${business.reviewCount.value ?? 0} reviews)`,
        ]
      : []),
    ...issues.map((i) => `Observed: ${i}`),
    `Sender role: ${profile.role}`,
  ];

  const missingInfoPrompts: string[] = [];
  if (profile.projects.length === 0) {
    missingInfoPrompts.push(
      isRo
        ? "Adaugă 1–2 proiecte reale sau un link de demo în pinvet.profile.json pentru credibilitate."
        : "Add 1–2 real projects or a demo link in pinvet.profile.json for stronger credibility.",
    );
  }
  if (!business.email.value && !business.phone.value && !business.whatsapp.value) {
    missingInfoPrompts.push(
      isRo
        ? "Nu s-a găsit un canal public de contact (telefon/email/WhatsApp); verifică manual."
        : "No public phone, email, or WhatsApp was found; verify contact details manually.",
    );
  }
  if (issues.length === 0) {
    missingInfoPrompts.push(
      isRo
        ? "Site-ul nu a avut probleme tehnice majore la audit; adaugă manual o observație vizuală înainte de trimitere."
        : "No major technical audit gaps were found; add a specific visual observation before sending.",
    );
  }

  const isConservative = issues.length === 0 || profile.projects.length === 0;
  const fullName = formatHumanName(profile.name);
  const shortName = formatFirstName(profile.name);
  const servicesText = normalizeServicesForLanguage(profile.services, isRo);
  const goalText = normalizeGoalForLanguage(profile.goal, isRo);
  const ratingCompliment = buildRatingCompliment(business, isRo);

  let subject: string | undefined;
  let body: string;

  if (isRo) {
    const greeting = isCasualChannel
      ? `Bună ziua! 👋`
      : profile.tone === "professional"
        ? `Bună ziua, echipa ${business.name},`
        : `Bună ziua!`;

    subject =
      profile.channel === "email"
        ? audit.status === "no_website"
          ? `Idee de site pentru ${business.name}`
          : `Câteva idei utile pentru site-ul ${business.name}`
        : undefined;

    const intro = `Sunt ${fullName || shortName ? `${fullName || shortName}, ` : ""}${profile.role} și mă ocup de ${servicesText}.${profile.projects.length > 0 ? ` Recent am lucrat la ${profile.projects.slice(0, 2).join(" și ")}.` : ""}`;

    const observation =
      issues.length > 0
        ? `Am dat de ${business.name} căutând afaceri locale.${ratingCompliment ? `${ratingCompliment}, dar am observat că ` : " Am observat că "}${issues.join(", iar ")}.`
        : `Am dat de ${business.name}${ratingCompliment ? ` și${ratingCompliment.trimStart()}` : ""}. Voiam să vă întreb dacă aveți în plan îmbunătățiri pe partea de ${servicesText}.`;

    const cta = isCasualChannel
      ? `Vă scriu simplu ca ${goalText}. Dacă sunteți deschiși, pot să vă trimit o schiță rapidă sau să auzim 5 minute — fără nicio obligație.`
      : `Scopul meu este ${goalText}. Dacă vi se pare util, pot reveni cu câteva idei concrete sau o discuție scurtă de 10 minute, fără obligații.`;

    const closing = isCasualChannel
      ? `Mulțumesc și spor la treabă!\n${shortName || fullName || profile.role}`
      : `Mulțumesc,\n${fullName || profile.role}`;

    body = `${greeting}\n\n${intro}\n\n${observation}\n\n${cta}\n\n${closing}`;
  } else {
    const greeting = isCasualChannel
      ? `Hi ${business.name} team!`
      : `Hello ${business.name} team,`;

    subject =
      profile.channel === "email"
        ? audit.status === "no_website"
          ? `Quick website idea for ${business.name}`
          : `A couple of quick ideas for ${business.name}'s website`
        : undefined;

    const intro = `I'm ${fullName ? `${fullName}, ` : ""}${profile.role}, and I help local businesses with ${servicesText}.${profile.projects.length > 0 ? ` Recently I built ${profile.projects.slice(0, 2).join(" and ")}.` : ""}`;

    const observation =
      issues.length > 0
        ? `I came across ${business.name}.${ratingCompliment ? `${ratingCompliment}, and noticed that ` : " I noticed that "}${issues.join(", and ")}.`
        : `I came across ${business.name}${ratingCompliment ? ` and${ratingCompliment.trimStart()}` : ""} and wanted to see if you're currently looking to improve ${servicesText}.`;

    const cta = `I'm reaching out to ${goalText}. If useful, I'd be happy to share a quick mockup or chat for 5–10 minutes — no pressure at all.`;
    const closing = isCasualChannel
      ? `Thanks!\n${shortName || fullName || profile.role}`
      : `Best,\n${fullName || profile.role}`;

    body = `${greeting}\n\n${intro}\n\n${observation}\n\n${cta}\n\n${closing}`;
  }

  body = filterExclusions(body, profile.exclusions);
  if (subject) {
    subject = filterExclusions(subject, profile.exclusions);
  }

  return {
    ...(subject ? { subject } : {}),
    body,
    channel: profile.channel,
    language: profile.language,
    groundedFacts,
    missingInfoPrompts,
    isConservative,
    generatedBy: "deterministic",
    disclaimer:
      "Draft prepared for human review only (never sent automatically). Verify all details before sending.",
  };
}
