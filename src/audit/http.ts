import { assertHostAllowed, normalizeUrl } from "../inputs/normalize.js";

export interface HttpFetchOptions {
  timeoutMs: number;
  maxRedirects: number;
  maxHtmlBytes: number;
  allowPrivate: boolean;
  userAgent?: string;
}

export interface HttpFetchResult {
  ok: boolean;
  blockedPrivateIp?: boolean;
  invalidUrl?: boolean;
  requestedUrl: string;
  finalUrl?: string;
  httpStatus?: number;
  redirectChain: string[];
  headers: Record<string, string>;
  ttfbMs?: number;
  totalMs?: number;
  html?: string;
  htmlBytes?: number;
  truncated?: boolean;
  error?: string;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function fetchPage(
  rawUrl: string,
  opts: HttpFetchOptions,
): Promise<HttpFetchResult> {
  const norm = normalizeUrl(rawUrl);
  if (!norm.ok) {
    return {
      ok: false,
      invalidUrl: true,
      requestedUrl: rawUrl,
      redirectChain: [],
      headers: {},
      error: norm.reason,
    };
  }

  let currentUrl = norm.url;
  let currentHost = norm.hostname;
  const redirectChain: string[] = [];
  const startTime = performance.now();

  for (let hop = 0; hop <= opts.maxRedirects; hop++) {
    const hostCheck = await assertHostAllowed(currentHost, opts.allowPrivate);
    if (!hostCheck.allowed) {
      return {
        ok: false,
        blockedPrivateIp: true,
        requestedUrl: norm.url,
        finalUrl: currentUrl,
        redirectChain,
        headers: {},
        error: hostCheck.reason,
      };
    }

    let response: Response;
    try {
      response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(opts.timeoutMs),
        headers: {
          "User-Agent":
            opts.userAgent ??
            "PinVet/0.1 (+https://github.com/pinvet/pinvet; deterministic-audit)",
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Encoding": "gzip, deflate, br",
        },
      });
    } catch (err) {
      return {
        ok: false,
        requestedUrl: norm.url,
        finalUrl: currentUrl,
        redirectChain,
        headers: {},
        totalMs: Math.round(performance.now() - startTime),
        error: err instanceof Error ? err.message : String(err),
      };
    }

    const ttfbMs = Math.round(performance.now() - startTime);
    const location = response.headers.get("location");

    if (REDIRECT_STATUSES.has(response.status) && location) {
      // Cancel body before following redirect
      await response.body?.cancel().catch(() => undefined);
      if (hop === opts.maxRedirects) {
        return {
          ok: false,
          requestedUrl: norm.url,
          finalUrl: currentUrl,
          httpStatus: response.status,
          redirectChain,
          headers: {},
          ttfbMs,
          totalMs: Math.round(performance.now() - startTime),
          error: `Exceeded maximum redirect limit (${opts.maxRedirects})`,
        };
      }

      let nextUrlObj: URL;
      try {
        nextUrlObj = new URL(location, currentUrl);
      } catch {
        return {
          ok: false,
          requestedUrl: norm.url,
          finalUrl: currentUrl,
          httpStatus: response.status,
          redirectChain,
          headers: {},
          ttfbMs,
          totalMs: Math.round(performance.now() - startTime),
          error: `Invalid redirect Location header "${location}"`,
        };
      }

      const nextNorm = normalizeUrl(nextUrlObj.toString());
      if (!nextNorm.ok) {
        return {
          ok: false,
          invalidUrl: true,
          requestedUrl: norm.url,
          finalUrl: currentUrl,
          redirectChain,
          headers: {},
          error: `Redirect to disallowed URL: ${nextNorm.reason}`,
        };
      }

      redirectChain.push(currentUrl);
      currentUrl = nextNorm.url;
      currentHost = nextNorm.hostname;
      continue;
    }

    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });

    const chunks: Uint8Array[] = [];
    let receivedBytes = 0;
    let truncated = false;

    if (response.body) {
      const reader = response.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;

          if (receivedBytes + value.byteLength > opts.maxHtmlBytes) {
            const allowed = opts.maxHtmlBytes - receivedBytes;
            if (allowed > 0) {
              chunks.push(value.subarray(0, allowed));
              receivedBytes += allowed;
            }
            truncated = true;
            await reader.cancel().catch(() => undefined);
            break;
          }

          chunks.push(value);
          receivedBytes += value.byteLength;
        }
      } catch (err) {
        return {
          ok: false,
          requestedUrl: norm.url,
          finalUrl: currentUrl,
          httpStatus: response.status,
          redirectChain,
          headers,
          ttfbMs,
          totalMs: Math.round(performance.now() - startTime),
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }

    const totalMs = Math.round(performance.now() - startTime);
    const html = Buffer.concat(chunks).toString("utf8");

    return {
      ok: true,
      requestedUrl: norm.url,
      finalUrl: currentUrl,
      httpStatus: response.status,
      redirectChain,
      headers,
      ttfbMs,
      totalMs,
      html,
      htmlBytes: receivedBytes,
      truncated,
    };
  }

  return {
    ok: false,
    requestedUrl: norm.url,
    finalUrl: currentUrl,
    redirectChain,
    headers: {},
    error: `Exceeded maximum redirect limit (${opts.maxRedirects})`,
  };
}
