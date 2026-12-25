import type { PinVetReport } from "../types.js";

export function renderJsonReport(report: PinVetReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}
