import pc from "picocolors";
import type { CheckStatus, OpportunityTier } from "../types.js";
import { PINVET_VERSION } from "../types.js";

export interface ThemeOptions {
  color?: boolean;
  /** Override detected terminal width (useful for tests) */
  width?: number;
}

export function getTerminalWidth(explicit?: number): number {
  const raw = explicit ?? (process.stdout.columns || 80);
  return Math.max(32, Math.min(raw, 120));
}

function wrapText(text: string, maxLen: number): string[] {
  if (maxLen <= 4) return [text.slice(0, Math.max(1, maxLen))];
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word.length > maxLen ? `${word.slice(0, maxLen - 1)}…` : word;
    } else if (current.length + 1 + word.length <= maxLen) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word.length > maxLen ? `${word.slice(0, maxLen - 1)}…` : word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

const ANSI_REGEX = /\x1B\[[0-9;]*m/g;

export function stripAnsi(input: string): string {
  return input.replace(ANSI_REGEX, "");
}

export function shouldUseColor(explicit?: boolean): boolean {
  if (explicit === false) return false;
  if (process.env.NO_COLOR !== undefined && process.env.NO_COLOR !== "") {
    return false;
  }
  if (process.env.FORCE_COLOR === "0") return false;
  if (explicit === true) return true;
  if (process.env.FORCE_COLOR !== undefined && process.env.FORCE_COLOR !== "") {
    return true;
  }
  return Boolean(process.stdout.isTTY);
}

export interface Palette {
  color: boolean;
  brand: (s: string) => string;
  accent: (s: string) => string;
  mint: (s: string) => string;
  gold: (s: string) => string;
  coral: (s: string) => string;
  dim: (s: string) => string;
  bold: (s: string) => string;
  white: (s: string) => string;
}

export function createPalette(opts?: ThemeOptions): Palette {
  const color = shouldUseColor(opts?.color);
  if (!color) {
    const id = (s: string) => s;
    return {
      color: false,
      brand: id,
      accent: id,
      mint: id,
      gold: id,
      coral: id,
      dim: id,
      bold: id,
      white: id,
    };
  }
  return {
    color: true,
    brand: (s) => pc.bold(pc.cyan(s)),
    accent: (s) => pc.magenta(s),
    mint: (s) => pc.green(s),
    gold: (s) => pc.yellow(s),
    coral: (s) => pc.red(s),
    dim: (s) => pc.dim(s),
    bold: (s) => pc.bold(s),
    white: (s) => pc.white(s),
  };
}

const ASCII_LOGO_LINES = [
  "  ____  _      __     __   _   ",
  " |  _ \\(_)_ __ \\ \\   / /__| |_ ",
  " | |_) | | '_ \\ \\ \\ / / _ \\ __|",
  " |  __/| | | | | \\ V /  __/ |_ ",
  " |_|   |_|_| |_|  \\_/ \\___|\\__|",
];

export function renderBanner(opts?: ThemeOptions): string {
  const p = createPalette(opts);
  const termWidth = getTerminalWidth(opts?.width);

  const logoBlock =
    termWidth >= 36
      ? ASCII_LOGO_LINES.map((line, idx) => {
          if (!p.color) return line;
          if (idx < 2) return pc.bold(pc.cyan(line));
          if (idx < 4) return pc.cyan(line);
          return pc.green(line);
        })
      : [`  ${p.brand("◆ PinVet")} ${p.dim(`v${PINVET_VERSION}`)}`];

  const subtitleText = `Local-Business Web Auditor & Outreach Prep • v${PINVET_VERSION}`;
  const subtitleLines = wrapText(subtitleText, termWidth - 4).map((line) =>
    p.dim(`  ${line}`),
  );
  const dividerLen = Math.max(20, Math.min(58, termWidth - 4));
  const divider = p.dim(`  ${"─".repeat(dividerLen)}`);

  return ["", ...logoBlock, "", ...subtitleLines, divider, ""].join("\n");
}

export function renderSectionHeader(
  title: string,
  subtitle?: string,
  opts?: ThemeOptions,
): string {
  const p = createPalette(opts);
  const termWidth = getTerminalWidth(opts?.width);
  const maxBoxWidth = Math.max(28, Math.min(76, termWidth - 2));
  const maxInner = maxBoxWidth - 4; // "│ " + content + " │"

  const singleLinePlain = subtitle ? `${title} — ${subtitle}` : title;

  if (singleLinePlain.length <= maxInner) {
    const innerWidth = Math.max(Math.min(48, maxInner), singleLinePlain.length);
    const boxWidth = innerWidth + 2;
    const pad = " ".repeat(Math.max(0, innerWidth - singleLinePlain.length));
    const top = p.dim(`╭${"─".repeat(boxWidth)}╮`);
    const mid = `${p.dim("│")} ${p.bold(p.brand(title))}${subtitle ? p.dim(` — ${subtitle}`) : ""}${pad} ${p.dim("│")}`;
    const bot = p.dim(`╰${"─".repeat(boxWidth)}╯`);
    return [top, mid, bot].join("\n");
  }

  // Multi-line responsive box: title on line 1, wrapped subtitle below
  const titleLines = wrapText(title, maxInner);
  const subLines = subtitle ? wrapText(subtitle, maxInner) : [];
  const allPlain = [...titleLines, ...subLines];
  const innerWidth = Math.min(
    maxInner,
    Math.max(Math.min(44, maxInner), ...allPlain.map((l) => l.length)),
  );
  const boxWidth = innerWidth + 2;

  const lines: string[] = [p.dim(`╭${"─".repeat(boxWidth)}╮`)];
  for (const tl of titleLines) {
    const pad = " ".repeat(Math.max(0, innerWidth - tl.length));
    lines.push(`${p.dim("│")} ${p.bold(p.brand(tl))}${pad} ${p.dim("│")}`);
  }
  for (const sl of subLines) {
    const pad = " ".repeat(Math.max(0, innerWidth - sl.length));
    lines.push(`${p.dim("│")} ${p.dim(sl)}${pad} ${p.dim("│")}`);
  }
  lines.push(p.dim(`╰${"─".repeat(boxWidth)}╯`));
  return lines.join("\n");
}

export function renderStatusBadge(status: CheckStatus, opts?: ThemeOptions): string {
  const p = createPalette(opts);
  switch (status) {
    case "pass":
      return p.mint("✓ PASS");
    case "warn":
      return p.gold("⚠ WARN");
    case "fail":
      return p.coral("✗ FAIL");
    case "skip":
      return p.dim("– SKIP");
  }
}

export function renderOpportunityBadge(
  tier: OpportunityTier,
  opts?: ThemeOptions,
): string {
  const p = createPalette(opts);
  switch (tier) {
    case "high":
      return p.bold(p.coral("● HIGH"));
    case "medium":
      return p.bold(p.gold("● MED "));
    case "low":
      return p.brand("● LOW ");
    case "none":
      return p.mint("● NONE");
  }
}

export function renderScoreBar(
  score: number,
  width = 12,
  opts?: ThemeOptions,
): string {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const filled = Math.round((clamped / 100) * width);
  const empty = Math.max(0, width - filled);
  const p = createPalette(opts);
  const barRaw = "█".repeat(filled) + "░".repeat(empty);
  let bar = barRaw;
  if (p.color) {
    if (clamped >= 75) bar = pc.green(barRaw);
    else if (clamped >= 50) bar = pc.yellow(barRaw);
    else bar = pc.red(barRaw);
  }
  const label = String(clamped).padStart(3, " ");
  return `${bar} ${p.bold(label)}`;
}

export function renderKeyValue(
  label: string,
  value: string,
  opts?: ThemeOptions,
): string {
  const p = createPalette(opts);
  return `  ${p.dim(label.padEnd(20, " "))} ${value}`;
}

export function renderNotice(
  kind: "info" | "success" | "warn" | "error",
  message: string,
  opts?: ThemeOptions,
): string {
  const p = createPalette(opts);
  switch (kind) {
    case "info":
      return `${p.brand("ℹ")} ${message}`;
    case "success":
      return `${p.mint("✓")} ${message}`;
    case "warn":
      return `${p.gold("⚠")} ${message}`;
    case "error":
      return `${p.coral("✗")} ${message}`;
  }
}

export interface ProgressReporter {
  update: (completed: number, label?: string) => void;
  finish: (summary?: string) => void;
}

export function createProgress(
  total: number,
  opts?: ThemeOptions & { quiet?: boolean },
): ProgressReporter {
  const quiet = Boolean(opts?.quiet);
  const isTty = Boolean(process.stdout.isTTY);
  const p = createPalette(opts);

  return {
    update(completed: number, label?: string) {
      if (quiet) return;
      const safeTotal = Math.max(1, total);
      const pct = Math.min(100, Math.round((completed / safeTotal) * 100));
      const bar = renderScoreBar(pct, 16, opts);
      const suffix = label ? p.dim(`  ${label.slice(0, 42)}`) : "";
      const line = `  Scanning ${completed}/${total}  ${bar}%${suffix}`;
      if (isTty) {
        process.stdout.write(`\r\x1B[2K${line}`);
      }
    },
    finish(summary?: string) {
      if (quiet) return;
      if (isTty) {
        process.stdout.write("\r\x1B[2K");
      }
      if (summary) {
        console.log(renderNotice("success", summary, opts));
      }
    },
  };
}
