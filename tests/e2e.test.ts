import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { PinVetReport } from "../src/types.js";

const execFileAsync = promisify(execFile);
const CLI_PATH = path.resolve(process.cwd(), "dist/cli.js");

let server: http.Server;
let baseUrl = "";
const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "pinvet-e2e-"));
  tempDirs.push(dir);
  return dir;
}

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const url = req.url ?? "/";
    if (url === "/bistro") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Bistro Central Bucharest</title>
        <meta name="description" content="Local Romanian bistro in Bucharest with seasonal menu and table booking." />
        <link rel="canonical" href="${baseUrl}/bistro" />
      </head><body>
        <h1>Bistro Central</h1>
        <a href="tel:+40721111222">Call</a>
        <a href="/contact">Contact</a>
      </body></html>`);
      return;
    }
    if (url === "/contact") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><body><a href="mailto:salut@bistro.ro">Email</a></body></html>`);
      return;
    }
    if (url === "/weak") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><body><p>Hello</p></body></html>`);
      return;
    }
    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((d) => rm(d, { recursive: true, force: true })),
  );
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("End-to-end CLI scan", () => {
  it("runs core audit from CLI URLs and generates HTML, JSON, and CSV without optional modules", async () => {
    const dir = await makeTempDir();
    const outPath = path.join(dir, "audit.html");

    const { stdout } = await execFileAsync(process.execPath, [
      CLI_PATH,
      "--no-color",
      "scan",
      `${baseUrl}/bistro`,
      `${baseUrl}/weak`,
      "--allow-private",
      "--format",
      "html,json,csv",
      "--out",
      outPath,
    ]);

    expect(stdout).toContain("Audit Summary");
    expect(stdout).toContain("core audit only");
    expect(stdout).not.toContain("Outreach Drafts");

    const jsonText = await readFile(path.join(dir, "audit.json"), "utf8");
    const report = JSON.parse(jsonText) as PinVetReport;
    expect(report.schemaVersion).toBe(1);
    expect(report.leads).toHaveLength(2);
    expect(report.leads[0]!.outreach).toBeUndefined();
    expect(report.leads[0]!.buildPrompt).toBeUndefined();

    const htmlText = await readFile(path.join(dir, "audit.html"), "utf8");
    expect(htmlText).toContain("<!doctype html>");
    expect(htmlText).toContain("salut@bistro.ro");

    const csvText = await readFile(path.join(dir, "audit.csv"), "utf8");
    expect(csvText).toContain("rank,name,category");
  });

  it("runs full CSV scan with profile, Romanian outreach, AI build prompts, and RO holiday schedule", async () => {
    const dir = await makeTempDir();
    const csvPath = path.join(dir, "leads.csv");
    const profilePath = path.join(dir, "profile.json");
    const outPath = path.join(dir, "full.json");

    await writeFile(
      csvPath,
      [
        "name,website,category,area,phone",
        `Bistro Central,${baseUrl}/bistro,restaurant,Bucharest,+40 721 111 222`,
        "Service Auto Fara Site,,auto-service,Bucharest,+40 722 333 444",
      ].join("\n"),
      "utf8",
    );

    await writeFile(
      profilePath,
      JSON.stringify({
        name: "Alex",
        role: "student la FMI, specializarea Informatică",
        experienceLevel: "anul 2",
        projects: ["site demo cafenea locală"],
        services: ["site responsive", "SEO local"],
        goal: "să propun un scurt demo gratuit",
        tone: "friendly",
        length: "short",
        channel: "email",
        language: "ro",
        exclusions: [],
      }),
      "utf8",
    );

    await execFileAsync(process.execPath, [
      CLI_PATH,
      "--no-color",
      "scan",
      "--input",
      csvPath,
      "--profile",
      profilePath,
      "--business-type",
      "restaurant",
      "--location",
      "Bucharest",
      "--country",
      "RO",
      "--timezone",
      "Europe/Bucharest",
      "--outreach",
      "--prompts",
      "--schedule",
      "--allow-private",
      "--format",
      "json",
      "--out",
      outPath,
      "--quiet",
    ]);

    const report = JSON.parse(await readFile(outPath, "utf8")) as PinVetReport;
    expect(report.leads).toHaveLength(2);
    expect(report.enabledFeatures).toEqual({
      outreach: true,
      prompts: true,
      schedule: true,
    });

    const top = report.leads[0]!;
    expect(top.outreach?.language).toBe("ro");
    expect(top.outreach?.body).toContain("student la FMI");
    expect(top.buildPrompt?.language).toBe("ro");
    expect(top.schedule?.holidaySource).toContain("RO");
  });

  it("blocks private loopback URLs by default when --allow-private is not passed", async () => {
    const dir = await makeTempDir();
    const outPath = path.join(dir, "blocked.json");

    await execFileAsync(process.execPath, [
      CLI_PATH,
      "scan",
      `${baseUrl}/bistro`,
      "--format",
      "json",
      "--out",
      outPath,
      "--quiet",
    ]);

    const report = JSON.parse(await readFile(outPath, "utf8")) as PinVetReport;
    expect(report.leads[0]!.audit.status).toBe("blocked_private_ip");
  });
});
