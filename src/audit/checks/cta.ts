import type { CheckResult, PinVetConfig } from "../../types.js";
import type { ParsedHtmlContext } from "../html.js";

const BOOKING_KEYWORDS =
  /\b(book|booking|appointment|schedule|reserve|reservation|rezerv|programar|programare)\b/i;

export function checkCta(
  ctx: ParsedHtmlContext,
  config: PinVetConfig,
): CheckResult {
  const telLinks: string[] = [];
  const whatsappLinks: string[] = [];
  const bookingLinks: string[] = [];
  const mailtoLinks: string[] = [];

  for (const link of ctx.links) {
    const hrefLower = link.href.toLowerCase();
    if (hrefLower.startsWith("tel:")) {
      telLinks.push(link.href);
    } else if (hrefLower.startsWith("mailto:")) {
      mailtoLinks.push(link.href);
    } else if (
      hrefLower.includes("wa.me/") ||
      hrefLower.includes("api.whatsapp.com/") ||
      hrefLower.includes("whatsapp.com/send")
    ) {
      whatsappLinks.push(link.href);
    }

    const matchesDomain = config.bookingDomains.some((d) =>
      hrefLower.includes(d.toLowerCase()),
    );
    const matchesText =
      BOOKING_KEYWORDS.test(link.text) || BOOKING_KEYWORDS.test(link.href);

    if (matchesDomain || matchesText) {
      bookingLinks.push(link.href);
    }
  }

  let score = 0;
  const found: string[] = [];
  const missing: string[] = [];

  if (telLinks.length > 0) {
    score += 35;
    found.push("tel:");
  } else {
    missing.push("clickable tel: link");
  }

  if (whatsappLinks.length > 0) {
    score += 20;
    found.push("WhatsApp");
  }

  if (bookingLinks.length > 0) {
    score += 30;
    found.push("booking/reservation CTA");
  } else {
    missing.push("booking/reservation CTA");
  }

  if (mailtoLinks.length > 0 || ctx.formsCount > 0) {
    score += 15;
    found.push(ctx.formsCount > 0 ? "contact form" : "mailto:");
  } else {
    missing.push("contact form / mailto:");
  }

  score = Math.min(100, score);
  const status = score >= 70 ? "pass" : score >= 35 ? "warn" : "fail";
  const summary =
    found.length > 0
      ? `Found: ${found.join(", ")}${missing.length > 0 ? ` • Missing: ${missing.join(", ")}` : ""}`
      : "No clickable phone, WhatsApp, booking, or contact form CTA detected";

  return {
    category: "cta",
    id: "cta",
    label: "Conversion CTAs (Phone / WhatsApp / Booking)",
    status,
    score,
    summary,
    evidence: {
      telCount: telLinks.length,
      whatsappCount: whatsappLinks.length,
      bookingCount: bookingLinks.length,
      mailtoCount: mailtoLinks.length,
      formsCount: ctx.formsCount,
    },
  };
}
