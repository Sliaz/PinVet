import pLimit from "p-limit";
import type {
  AuditResult,
  BusinessRecord,
  ExtractedContacts,
  PinVetConfig,
  SearchCriteria,
} from "../types.js";
import { fetchPage } from "./http.js";
import { inspectTls } from "./tls.js";
import { parseHtml } from "./html.js";
import {
  extractContactsFromHtml,
  findContactPageUrl,
  mergeExtractedContacts,
} from "./contact.js";
import { checkAvailability } from "./checks/availability.js";
import { checkSsl } from "./checks/ssl.js";
import { checkSpeed } from "./checks/speed.js";
import { checkMobile } from "./checks/mobile.js";
import { checkLocalSeo } from "./checks/local-seo.js";
import { checkCta } from "./checks/cta.js";
import { checkNiche } from "./checks/niche.js";

export interface AuditedBusiness {
  business: BusinessRecord;
  audit: AuditResult;
}

export async function auditBusiness(
  business: BusinessRecord,
  config: PinVetConfig,
  criteria?: SearchCriteria,
): Promise<AuditedBusiness> {
  const auditedAt = new Date().toISOString();

  if (!business.website.value) {
    return {
      business,
      audit: {
        status: "no_website",
        redirectChain: [],
        checks: [],
        warnings: ["Business has no website URL on record."],
        extractedContacts: {},
        auditedAt,
      },
    };
  }

  const http = await fetchPage(business.website.value, {
    timeoutMs: config.timeoutMs,
    maxRedirects: config.maxRedirects,
    maxHtmlBytes: config.maxHtmlBytes,
    allowPrivate: config.allowPrivate,
  });

  if (http.invalidUrl) {
    return {
      business,
      audit: {
        status: "invalid_url",
        requestedUrl: http.requestedUrl,
        redirectChain: http.redirectChain,
        checks: [],
        warnings: [http.error ?? "Invalid website URL"],
        extractedContacts: {},
        error: http.error,
        auditedAt,
      },
    };
  }

  if (http.blockedPrivateIp) {
    return {
      business,
      audit: {
        status: "blocked_private_ip",
        requestedUrl: http.requestedUrl,
        finalUrl: http.finalUrl,
        redirectChain: http.redirectChain,
        checks: [],
        warnings: [http.error ?? "Blocked private/loopback IP"],
        extractedContacts: {},
        error: http.error,
        auditedAt,
      },
    };
  }

  if (!http.ok || !http.finalUrl) {
    return {
      business,
      audit: {
        status: "unreachable",
        requestedUrl: http.requestedUrl,
        finalUrl: http.finalUrl,
        httpStatus: http.httpStatus,
        redirectChain: http.redirectChain,
        ttfbMs: http.ttfbMs,
        totalMs: http.totalMs,
        checks: [checkAvailability(http)],
        warnings: [http.error ?? "Website unreachable"],
        extractedContacts: {},
        error: http.error,
        auditedAt,
      },
    };
  }

  const tls = await inspectTls(http.finalUrl, Math.min(config.timeoutMs, 5000));
  const ctx = parseHtml(http.html ?? "", http.httpStatus, http.finalUrl);
  const warnings = [...ctx.warnings];
  if (http.truncated) {
    warnings.push(
      `HTML response exceeded ${Math.round(config.maxHtmlBytes / 1024)} KB cap and was truncated.`,
    );
  }

  // Skip extracting placeholder contacts (e.g. cPanel webmaster@) if hosting is suspended/parked
  let extracted: ExtractedContacts = ctx.suspendedOrParkedReason
    ? {}
    : extractContactsFromHtml(ctx, "website_html", auditedAt);

  // Optional max-1 same-origin /contact page fetch if email, phone, or hours are still missing
  const needsContactFetch =
    !ctx.suspendedOrParkedReason &&
    ((business.email.source === "missing" && !extracted.email) ||
      (business.phone.source === "missing" && !extracted.phone) ||
      (business.openingHours.source === "missing" && !extracted.openingHours));

  if (needsContactFetch) {
    const contactUrl = findContactPageUrl(ctx, http.finalUrl);
    if (contactUrl) {
      const contactHttp = await fetchPage(contactUrl, {
        timeoutMs: Math.min(config.timeoutMs, 6000),
        maxRedirects: 2,
        maxHtmlBytes: Math.min(config.maxHtmlBytes, 1024 * 1024),
        allowPrivate: config.allowPrivate,
      });
      if (contactHttp.ok && contactHttp.html) {
        const contactCtx = parseHtml(
          contactHttp.html,
          contactHttp.httpStatus,
          contactHttp.finalUrl,
        );
        const fromContact = extractContactsFromHtml(
          contactCtx,
          "website_contact_page",
          auditedAt,
        );
        extracted = {
          phone: extracted.phone ?? fromContact.phone,
          email: extracted.email ?? fromContact.email,
          whatsapp: extracted.whatsapp ?? fromContact.whatsapp,
          openingHours: extracted.openingHours ?? fromContact.openingHours,
          contactPageUrl: contactHttp.finalUrl ?? contactUrl,
        };
      }
    }
  }

  const enrichedBusiness = mergeExtractedContacts(business, extracted);
  const nicheHint = criteria?.businessType ?? enrichedBusiness.category.value ?? undefined;

  const checks = [
    checkAvailability(http, ctx.suspendedOrParkedReason),
    checkSsl(tls, config),
    checkSpeed(http, config),
    checkMobile(ctx),
    checkLocalSeo(ctx),
    checkCta(ctx, config),
    checkNiche(ctx, nicheHint),
  ];

  return {
    business: enrichedBusiness,
    audit: {
      status: "ok",
      requestedUrl: http.requestedUrl,
      finalUrl: http.finalUrl,
      httpStatus: http.httpStatus,
      redirectChain: http.redirectChain,
      ttfbMs: http.ttfbMs,
      totalMs: http.totalMs,
      htmlBytes: http.htmlBytes,
      checks,
      warnings,
      extractedContacts: extracted,
      auditedAt,
    },
  };
}

export async function auditBusinesses(
  businesses: BusinessRecord[],
  config: PinVetConfig,
  criteria?: SearchCriteria,
  onProgress?: (completed: number, business: BusinessRecord) => void,
): Promise<AuditedBusiness[]> {
  const limit = pLimit(Math.max(1, config.concurrency));
  let completed = 0;

  return Promise.all(
    businesses.map((biz) =>
      limit(async () => {
        const result = await auditBusiness(biz, config, criteria);
        completed += 1;
        onProgress?.(completed, result.business);
        return result;
      }),
    ),
  );
}
