import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config/defaults.js";
import { buildBusinessFromUrl, missing } from "../src/inputs/normalize.js";
import { auditBusiness, auditBusinesses } from "../src/audit/runner.js";
import type { BusinessRecord } from "../src/types.js";

let server: http.Server;
let baseUrl = "";

const GOOD_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Bistro Central Bucharest — Modern Romanian Kitchen</title>
  <meta name="description" content="Fresh seasonal Romanian dishes in central Bucharest. Book a table online or call us directly." />
  <link rel="canonical" href="http://127.0.0.1/good" />
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    "name": "Bistro Central",
    "telephone": "+40 721 111 222",
    "openingHoursSpecification": [
      {
        "@type": "OpeningHoursSpecification",
        "dayOfWeek": ["Monday", "Tuesday"],
        "opens": "11:00",
        "closes": "22:00"
      }
    ]
  }
  </script>
</head>
<body>
  <h1>Bistro Central</h1>
  <p>Explore our seasonal menu and reserve your table online.</p>
  <a href="tel:+40721111222">Call us</a>
  <a href="https://wa.me/40721111222">WhatsApp</a>
  <a href="https://ialoc.ro/bistro-central">Reserve a table</a>
  <a href="/contact">Contact Us</a>
  <form><input type="email" /></form>
</body>
</html>`;

const CONTACT_HTML = `<!doctype html>
<html><body>
  <h1>Contact</h1>
  <a href="mailto:hello@bistro-central.ro">Email us</a>
</body></html>`;

const POOR_HTML = `<!doctype html><html><head><title>Hi</title></head><body><div>Welcome</div></body></html>`;

const SPA_HTML = `<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>`;

const SUSPENDED_HTML = `<!doctype html><html><head><title>Account Suspended</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><h1>Account Suspended</h1><p>This Account has been suspended. Contact your hosting provider for more information.</p><a href="mailto:webmaster@clinic.ro">Webmaster</a></body></html>`;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const url = req.url ?? "/";
    if (url === "/good") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(GOOD_HTML);
      return;
    }
    if (url === "/contact") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(CONTACT_HTML);
      return;
    }
    if (url === "/poor") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(POOR_HTML);
      return;
    }
    if (url === "/spa") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(SPA_HTML);
      return;
    }
    if (url === "/suspended") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(SUSPENDED_HTML);
      return;
    }
    if (url === "/redirect") {
      res.writeHead(302, { Location: "/good" });
      res.end();
      return;
    }
    if (url === "/loop") {
      res.writeHead(302, { Location: "/loop" });
      res.end();
      return;
    }
    if (url === "/huge") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<html><body>" + "A".repeat(120_000) + "</body></html>");
      return;
    }
    res.writeHead(404);
    res.end("Not Found");
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("Deterministic audit engine", () => {
  it("blocks private/loopback IPs by default (SSRF protection)", async () => {
    const biz = buildBusinessFromUrl(`${baseUrl}/good`, 0);
    const res = await auditBusiness(biz, { ...DEFAULT_CONFIG, allowPrivate: false });
    expect(res.audit.status).toBe("blocked_private_ip");
  });

  it("handles businesses with no website cleanly", async () => {
    const biz: BusinessRecord = {
      ...buildBusinessFromUrl("https://placeholder.example", 0),
      name: "No Site Auto",
      website: missing("No website listed"),
    };
    const res = await auditBusiness(biz, DEFAULT_CONFIG);
    expect(res.audit.status).toBe("no_website");
    expect(res.audit.checks).toEqual([]);
  });

  it("audits a well-structured local business, enriches email from /contact, and extracts JSON-LD hours", async () => {
    const biz = buildBusinessFromUrl(`${baseUrl}/good`, 0);
    const res = await auditBusiness(
      biz,
      { ...DEFAULT_CONFIG, allowPrivate: true },
      { businessType: "restaurant" },
    );

    expect(res.audit.status).toBe("ok");
    expect(res.business.phone).toMatchObject({
      value: "+40 721 111 222",
      source: "website_jsonld",
    });
    expect(res.business.email).toMatchObject({
      value: "hello@bistro-central.ro",
      source: "website_contact_page",
    });
    expect(res.business.whatsapp.source).toBe("website_html");
    expect(res.business.openingHours.source).toBe("website_jsonld");
    expect(res.business.openingHours.value?.periods).toHaveLength(2);

    const byCat = Object.fromEntries(res.audit.checks.map((c) => [c.category, c]));
    expect(byCat.mobile?.status).toBe("pass");
    expect(byCat.localSeo?.status).toBe("pass");
    expect(byCat.cta?.status).toBe("pass");
    expect(byCat.niche?.status).toBe("pass");
  });

  it("detects poor sites, SPA shells, redirects, redirect loops, and body caps", async () => {
    const cfg = { ...DEFAULT_CONFIG, allowPrivate: true, maxRedirects: 2, maxHtmlBytes: 40_000 };

    const poor = await auditBusiness(buildBusinessFromUrl(`${baseUrl}/poor`, 1), cfg);
    const poorByCat = Object.fromEntries(poor.audit.checks.map((c) => [c.category, c]));
    expect(poorByCat.mobile?.status).toBe("fail");
    expect(poorByCat.localSeo?.status).toBe("fail");
    expect(poorByCat.cta?.status).toBe("fail");

    const spa = await auditBusiness(buildBusinessFromUrl(`${baseUrl}/spa`, 2), cfg);
    expect(spa.audit.warnings.some((w) => /SPA/i.test(w))).toBe(true);

    const redir = await auditBusiness(buildBusinessFromUrl(`${baseUrl}/redirect`, 3), cfg);
    expect(redir.audit.status).toBe("ok");
    expect(redir.audit.redirectChain).toHaveLength(1);

    const loop = await auditBusiness(buildBusinessFromUrl(`${baseUrl}/loop`, 4), cfg);
    expect(loop.audit.status).toBe("unreachable");
    expect(loop.audit.error).toMatch(/redirect/i);

    const huge = await auditBusiness(buildBusinessFromUrl(`${baseUrl}/huge`, 5), cfg);
    expect(huge.audit.status).toBe("ok");
    expect(huge.audit.htmlBytes).toBeLessThanOrEqual(40_000);
    expect(huge.audit.warnings.some((w) => /truncated/i.test(w))).toBe(true);
  });

  it("runs batch audits concurrently and reports progress", async () => {
    const items = [
      buildBusinessFromUrl(`${baseUrl}/good`, 0),
      buildBusinessFromUrl(`${baseUrl}/poor`, 1),
    ];
    const progressCalls: number[] = [];
    const results = await auditBusinesses(
      items,
      { ...DEFAULT_CONFIG, allowPrivate: true, concurrency: 2 },
      undefined,
      (done) => progressCalls.push(done),
    );
    expect(results).toHaveLength(2);
    expect(progressCalls.sort()).toEqual([1, 2]);
  });

  it("detects cPanel Account Suspended pages returning HTTP 200 and skips placeholder webmaster email", async () => {
    const biz = buildBusinessFromUrl(`${baseUrl}/suspended`, 6);
    const res = await auditBusiness(biz, { ...DEFAULT_CONFIG, allowPrivate: true });

    expect(res.audit.status).toBe("ok");
    const avail = res.audit.checks.find((c) => c.category === "availability");
    expect(avail?.status).toBe("fail");
    expect(avail?.score).toBe(0);
    expect(avail?.evidence.suspendedOrParked).toBe(true);
    expect(res.audit.warnings.some((w) => /suspended/i.test(w))).toBe(true);
    expect(res.business.email.source).toBe("missing");
  });
});
