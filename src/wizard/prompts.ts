import { confirm, input, password, select } from "@inquirer/prompts";
import type {
  LlmProvider,
  OptionalFeatures,
  OutreachLanguage,
  SearchCriteria,
  UserProfile,
} from "../types.js";
import {
  listSavedProfiles,
  loadProfile,
  saveNamedProfile,
  saveProfile,
  validateProfile,
  type SavedProfileEntry,
} from "../config/profile.js";
import { buildDefaultReportPath } from "../pipeline.js";
import {
  renderBanner,
  renderNotice,
  renderSectionHeader,
  type ThemeOptions,
} from "../ui/theme.js";

export type WizardInputSource =
  | { kind: "urls"; urls: string[] }
  | { kind: "file"; path: string }
  | { kind: "places"; query: string; limit: number; apiKey: string };

export interface WizardResult {
  source: WizardInputSource;
  criteria: SearchCriteria;
  features: OptionalFeatures;
  profile?: UserProfile;
  formats: Array<"html" | "json" | "csv">;
  outPath: string;
}

function splitCommaList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function runProfileWizard(
  existing?: UserProfile | null,
  opts?: ThemeOptions & { profilePath?: string; defaultLabel?: string },
): Promise<UserProfile> {
  console.log("");
  console.log(
    renderSectionHeader(
      "Your Outreach Profile",
      "Used strictly to personalize drafts — never invents facts",
      opts,
    ),
  );

  const profileLabel = !opts?.profilePath
    ? await input({
        message: "Profile name (so you can save & switch between multiple profiles, e.g. student-ro, freelance-en):",
        default: opts?.defaultLabel ?? "default",
        validate: (v) =>
          v.trim().length >= 1 ? true : "Please enter a short profile name.",
      })
    : "";

  const language = await select<OutreachLanguage>({
    message: "Language for generated outreach drafts & AI build prompts:",
    default: existing?.language ?? "ro",
    choices: [
      { name: "Romanian (ro)", value: "ro" },
      { name: "English (en)", value: "en" },
    ],
  });

  const isRo = language === "ro";

  const name = await input({
    message: "Your name (optional, press Enter to skip):",
    default: existing?.name ?? "",
  });

  const role = await input({
    message:
      "Who are you / your role? (e.g. student la FMI Informatică, freelance web developer):",
    default: existing?.role ?? "",
    validate: (v) => (v.trim().length >= 2 ? true : "Please enter at least 2 characters."),
  });

  const experienceLevel = await input({
    message: "Experience level (e.g. student / junior / 3+ years):",
    default: existing?.experienceLevel ?? "student",
    validate: (v) => (v.trim().length >= 1 ? true : "Please enter your experience level."),
  });

  const servicesRaw = await input({
    message: "Services you offer (comma-separated):",
    default:
      existing?.services.join(", ") ??
      (isRo
        ? "site-uri moderne adaptate pentru telefon, vizibilitate mai bună pe Google"
        : "responsive website redesign, local SEO basics"),
    validate: (v) =>
      splitCommaList(v).length > 0 ? true : "Enter at least one service.",
  });

  const projectsRaw = await input({
    message: "Relevant projects or results you can honestly mention (comma-separated, optional):",
    default: existing?.projects.join(", ") ?? "",
  });

  const goal = await input({
    message: "Goal of contacting them (e.g. ofer un demo gratuit pentru prima pagină):",
    default:
      existing?.goal ??
      (isRo
        ? "să vă arăt o idee scurtă de demo gratuit pentru prima pagină"
        : "share a concrete improvement idea and offer a short intro chat"),
    validate: (v) => (v.trim().length >= 2 ? true : "Please enter your outreach goal."),
  });

  const channel = await select<UserProfile["channel"]>({
    message: "Preferred outreach channel:",
    default: existing?.channel ?? "email",
    choices: [
      { name: "Email", value: "email" },
      { name: "WhatsApp", value: "whatsapp" },
      { name: "Phone call script", value: "phone" },
      { name: "Instagram DM", value: "instagram" },
      { name: "LinkedIn", value: "linkedin" },
    ],
  });

  const tone = await select<UserProfile["tone"]>({
    message: "Preferred tone:",
    default: existing?.tone ?? "friendly",
    choices: [
      { name: "Friendly & approachable", value: "friendly" },
      { name: "Professional & concise", value: "professional" },
      { name: "Direct & to the point", value: "direct" },
      { name: "Consultative", value: "consultative" },
    ],
  });

  const length = await select<UserProfile["length"]>({
    message: "Preferred draft length:",
    default: existing?.length ?? "short",
    choices: [
      { name: "Short (3–5 sentences)", value: "short" },
      { name: "Medium (1–2 short paragraphs)", value: "medium" },
      { name: "Detailed", value: "detailed" },
    ],
  });

  const exclusionsRaw = await input({
    message: "Anything you do NOT want mentioned (comma-separated, optional):",
    default: existing?.exclusions.join(", ") ?? "",
  });

  const profile = validateProfile({
    ...(name.trim() ? { name: name.trim() } : {}),
    role: role.trim(),
    experienceLevel: experienceLevel.trim(),
    projects: splitCommaList(projectsRaw),
    services: splitCommaList(servicesRaw),
    goal: goal.trim(),
    tone,
    length,
    channel,
    language,
    exclusions: splitCommaList(exclusionsRaw),
  });

  const shouldSave = await confirm({
    message: opts?.profilePath
      ? `Save this profile locally to ${opts.profilePath}?`
      : `Save profile "${profileLabel.trim()}" so you can reuse or switch profiles later?`,
    default: true,
  });

  if (shouldSave) {
    if (opts?.profilePath) {
      const saved = await saveProfile(profile, opts.profilePath);
      console.log(renderNotice("success", `Saved profile to ${saved}`, opts));
    } else {
      const { entry, storePath } = await saveNamedProfile(profileLabel.trim(), profile);
      console.log(
        renderNotice(
          "success",
          `Saved profile "${entry.label}" (${entry.id}) to ${storePath}`,
          opts,
        ),
      );
    }
  }

  return profile;
}

export async function runScanWizard(opts?: ThemeOptions): Promise<WizardResult> {
  console.log(renderBanner(opts));
  console.log(
    renderSectionHeader(
      "Quick Setup",
      "Essential inputs first — optional extras are simple y/N toggles",
      opts,
    ),
  );

  const sourceKind = await select<"urls" | "file" | "places">({
    message: "Where should PinVet get the businesses to audit?",
    choices: [
      { name: "Direct website URLs (paste 1 or more)", value: "urls" },
      { name: "Local CSV or TXT file", value: "file" },
      {
        name: "Google Places API (optional — requires GOOGLE_PLACES_API_KEY)",
        value: "places",
      },
    ],
  });

  let source: WizardInputSource;
  let businessType = "";
  let location = "";

  if (sourceKind === "urls") {
    const urlsRaw = await input({
      message: "Enter website URLs (separated by commas or spaces):",
      validate: (v) =>
        v.trim().length > 0 ? true : "Please enter at least one URL.",
    });
    const urls = urlsRaw
      .split(/[\s,]+/)
      .map((u) => u.trim())
      .filter(Boolean);
    source = { kind: "urls", urls };
  } else if (sourceKind === "file") {
    const filePath = await input({
      message: "Path to your CSV or TXT file:",
      validate: (v) =>
        v.trim().length > 0 ? true : "Please enter a file path.",
    });
    source = { kind: "file", path: filePath.trim() };
  } else {
    console.log("");
    console.log(
      renderSectionHeader(
        "Google Places API (New) Setup",
        "Key is asked per session and NEVER saved to disk",
        opts,
      ),
    );
    console.log("  1. Open https://console.cloud.google.com and create/select a project");
    console.log('  2. Search for "Places API (New)" and click Enable');
    console.log("  3. Go to APIs & Services -> Credentials -> Create Credentials -> API key");
    console.log('  4. (Recommended) Restrict the key to "Places API (New)" only');
    console.log("");
    console.log(
      renderNotice(
        "info",
        "Google Places API (New) includes a monthly free tier but requires a billing account. PinVet sends a minimal field mask and never stores or logs your key.",
        opts,
      ),
    );
    console.log("");

    const apiKey = await password({
      message: "Paste your Google Places API key (masked, used for this run only):",
      mask: "*",
      validate: (v) =>
        v.trim().length >= 10
          ? true
          : "Please enter a valid Google Places API key.",
    });

    businessType = await input({
      message: "What type of business are you looking for? (e.g. restaurant, service auto, dental):",
      validate: (v) =>
        v.trim().length >= 2 ? true : "Please enter a business type.",
    });

    location = await input({
      message: "City / area to search in (e.g. Bucharest, Sector 3 Bucharest):",
      validate: (v) =>
        v.trim().length >= 2 ? true : "Please enter a city or area.",
    });

    const limitRaw = await input({
      message: "Max results to fetch (1-60):",
      default: "20",
      validate: (v) => {
        const n = Number(v);
        return Number.isInteger(n) && n >= 1 && n <= 60
          ? true
          : "Enter an integer between 1 and 60.";
      },
    });
    source = {
      kind: "places",
      query: `${businessType.trim()} in ${location.trim()}`,
      limit: Number(limitRaw),
      apiKey: apiKey.trim(),
    };
  }

  if (sourceKind !== "places") {
    businessType = await input({
      message: "Business type / niche (optional, e.g. restaurant, auto-service, dental):",
      default: "",
    });

    location = await input({
      message: "Target city / area (optional, for criteria-fit scoring):",
      default: "",
    });
  }

  let onlyWithoutWebsite = false;
  if (sourceKind === "places" || sourceKind === "file") {
    onlyWithoutWebsite = await confirm({
      message: "Show ONLY businesses that have NO website? (y/N)",
      default: false,
    });
  }

  console.log("");
  console.log(
    renderSectionHeader(
      "Optional Modules",
      "Press Enter to skip any module you don't need",
      opts,
    ),
  );

  const enableOutreach = await confirm({
    message: "Generate personalized outreach drafts? (y/N)",
    default: false,
  });

  let profile: UserProfile | undefined;
  let llmProvider: LlmProvider | undefined;

  if (enableOutreach) {
    const savedProfiles: SavedProfileEntry[] = await listSavedProfiles();
    const legacyLocal = await loadProfile();

    if (savedProfiles.length > 0 || legacyLocal) {
      const choices: Array<{ name: string; value: string }> = savedProfiles.map(
        (entry) => ({
          name: `${entry.label} — ${entry.profile.role} (${entry.profile.language.toUpperCase()} / ${entry.profile.channel})`,
          value: `saved:${entry.id}`,
        }),
      );
      if (legacyLocal) {
        choices.push({
          name: `Local pinvet.profile.json — ${legacyLocal.role} (${legacyLocal.language.toUpperCase()} / ${legacyLocal.channel})`,
          value: "legacy",
        });
      }
      choices.push({ name: "+ Create a new profile", value: "new" });

      const picked = await select<string>({
        message: "Select an outreach profile or create a new one:",
        choices,
      });

      if (picked === "new") {
        profile = await runProfileWizard(null, opts);
      } else if (picked === "legacy" && legacyLocal) {
        profile = legacyLocal;
      } else {
        const id = picked.replace(/^saved:/, "");
        const match = savedProfiles.find((e) => e.id === id);
        profile = match ? match.profile : await runProfileWizard(null, opts);
      }
    } else {
      profile = await runProfileWizard(null, opts);
    }

    const enableLlm = await confirm({
      message: "Refine drafts with your own LLM API key (BYOK)? (y/N — deterministic by default)",
      default: false,
    });
    if (enableLlm) {
      llmProvider = await select<LlmProvider>({
        message: "Select BYOK LLM provider (API key read from environment variable):",
        choices: [
          { name: "OpenAI (OPENAI_API_KEY)", value: "openai" },
          { name: "Google Gemini (GEMINI_API_KEY)", value: "gemini" },
          { name: "Anthropic Claude (ANTHROPIC_API_KEY)", value: "anthropic" },
        ],
      });
    }
  }

  const enablePrompts = await confirm({
    message: "Generate structured AI build prompts for external AI assistants? (y/N)",
    default: false,
  });

  const enableSchedule = await confirm({
    message: "Suggest contact windows using opening hours & regional holidays? (y/N)",
    default: false,
  });

  let countryCode: string | undefined;
  let timezone: string | undefined;
  if (enableSchedule) {
    const cc = await input({
      message: "Country/region code for public holidays (e.g. RO, US, GB, DE):",
      default: "RO",
    });
    countryCode = cc.trim().toUpperCase() || undefined;
    const tz = await input({
      message: "Timezone (IANA format, e.g. Europe/Bucharest, optional):",
      default: countryCode === "RO" ? "Europe/Bucharest" : "",
    });
    timezone = tz.trim() || undefined;
  }

  const criteria: SearchCriteria = {
    ...(businessType.trim() ? { businessType: businessType.trim() } : {}),
    ...(location.trim() ? { location: location.trim() } : {}),
    ...(countryCode ? { countryCode } : {}),
    ...(timezone ? { timezone } : {}),
    ...(onlyWithoutWebsite ? { onlyWithoutWebsite: true } : {}),
  };

  const defaultOutPath = buildDefaultReportPath(criteria);
  const outPath = await input({
    message: "Output HTML report path:",
    default: defaultOutPath,
  });

  return {
    source,
    criteria,
    features: {
      outreach: enableOutreach,
      prompts: enablePrompts,
      schedule: enableSchedule,
      ...(llmProvider ? { llmProvider } : {}),
    },
    ...(profile ? { profile } : {}),
    formats: ["html"],
    outPath: outPath.trim() || defaultOutPath,
  };
}
