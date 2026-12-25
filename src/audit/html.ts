import * as cheerio from "cheerio";

export interface ParsedLink {
  href: string;
  text: string;
}

export interface ParsedHtmlContext {
  title: string;
  metaDescription: string;
  viewport: string;
  canonical: string;
  h1s: string[];
  bodyText: string;
  links: ParsedLink[];
  formsCount: number;
  jsonLdObjects: Array<Record<string, unknown>>;
  warnings: string[];
  hasSpaRoot: boolean;
  suspendedOrParkedReason?: string;
}

function flattenJsonLd(node: unknown, out: Array<Record<string, unknown>>): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) flattenJsonLd(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (Array.isArray(obj["@graph"])) {
    for (const item of obj["@graph"]) flattenJsonLd(item, out);
  }
  out.push(obj);
}

function detectSuspendedOrParked(
  title: string,
  bodyText: string,
  finalUrl?: string,
): string | undefined {
  const urlLower = (finalUrl ?? "").toLowerCase();
  if (
    urlLower.includes("/cgi-sys/suspendedpage") ||
    urlLower.includes("/suspendedpage.cgi")
  ) {
    return "cPanel hosting account suspended";
  }

  // Only inspect concise pages to avoid false positives on long articles mentioning these phrases
  if (bodyText.length > 2000) return undefined;
  const combined = `${title} ${bodyText}`;

  if (/\bthis account has been suspended\b/i.test(combined)) {
    return "Hosting account suspended";
  }
  if (
    /\baccount suspended\b/i.test(combined) &&
    /\b(hosting provider|cpanel|webmaster|administrator)\b/i.test(combined)
  ) {
    return "Hosting account suspended";
  }
  if (/\b(this domain has expired|domain has expired|domain expired)\b/i.test(combined)) {
    return "Domain expired";
  }
  if (
    /\b(this domain is for sale|this domain is parked|domain parked|sedoparking|buy this domain)\b/i.test(
      combined,
    )
  ) {
    return "Domain parked / for sale";
  }

  return undefined;
}

export function parseHtml(
  html: string,
  httpStatus?: number,
  finalUrl?: string,
): ParsedHtmlContext {
  const $ = cheerio.load(html);

  const title = $("title").first().text().trim();
  const metaDescription =
    $('meta[name="description"]').attr("content")?.trim() ??
    $('meta[property="og:description"]').attr("content")?.trim() ??
    "";
  const viewport = $('meta[name="viewport"]').attr("content")?.trim() ?? "";
  const canonical = $('link[rel="canonical"]').attr("href")?.trim() ?? "";

  const h1s: string[] = [];
  $("h1").each((_, el) => {
    const t = $(el).text().trim();
    if (t) h1s.push(t);
  });

  const links: ParsedLink[] = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")?.trim();
    if (href) {
      links.push({ href, text: $(el).text().trim() });
    }
  });

  const formsCount = $("form").length;

  const jsonLdObjects: Array<Record<string, unknown>> = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text().trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as unknown;
      flattenJsonLd(parsed, jsonLdObjects);
    } catch {
      // Ignore malformed JSON-LD blocks deterministically
    }
  });

  const hasSpaRoot =
    $("#root, #app, #__next, #__nuxt, [data-reactroot]").length > 0;

  // Clone-like text extraction excluding script/style
  $("script, style, noscript").remove();
  const bodyText = $("body").text().replace(/\s+/g, " ").trim();

  const warnings: string[] = [];
  const lowerHtml = html.toLowerCase();
  if (
    httpStatus === 403 ||
    httpStatus === 429 ||
    lowerHtml.includes("cf-browser-verification") ||
    lowerHtml.includes("just a moment...") ||
    lowerHtml.includes("attention required! | cloudflare")
  ) {
    warnings.push(
      "Possible WAF or bot-protection challenge detected; audit signals may be incomplete.",
    );
  }

  if (hasSpaRoot && bodyText.length < 160) {
    warnings.push(
      "Page appears to be a client-rendered JavaScript SPA with minimal static HTML; zero-browser audit may miss dynamically rendered content.",
    );
  }

  const suspendedOrParkedReason = detectSuspendedOrParked(
    title,
    bodyText,
    finalUrl,
  );
  if (suspendedOrParkedReason) {
    warnings.push(
      `Website appears unavailable: ${suspendedOrParkedReason} (even though HTTP returned ${httpStatus ?? 200}).`,
    );
  }

  return {
    title,
    metaDescription,
    viewport,
    canonical,
    h1s,
    bodyText,
    links,
    formsCount,
    jsonLdObjects,
    warnings,
    hasSpaRoot,
    ...(suspendedOrParkedReason ? { suspendedOrParkedReason } : {}),
  };
}
