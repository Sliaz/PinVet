import type { CheckResult } from "../../types.js";
import type { ParsedHtmlContext } from "../html.js";

export function checkMobile(ctx: ParsedHtmlContext): CheckResult {
  if (!ctx.viewport) {
    return {
      category: "mobile",
      id: "mobile",
      label: "Mobile Viewport",
      status: "fail",
      score: 0,
      summary: "Missing <meta name=\"viewport\"> tag (likely poor mobile layout)",
      evidence: { viewport: null },
    };
  }

  const lower = ctx.viewport.toLowerCase();
  const hasDeviceWidth = lower.includes("width=device-width");
  const blocksZoom =
    lower.includes("user-scalable=no") ||
    lower.includes("user-scalable=0") ||
    /maximum-scale\s*=\s*1(\.0+)?\b/.test(lower);

  if (!hasDeviceWidth) {
    return {
      category: "mobile",
      id: "mobile",
      label: "Mobile Viewport",
      status: "warn",
      score: 40,
      summary: "Viewport tag present, but missing width=device-width",
      evidence: { viewport: ctx.viewport, hasDeviceWidth, blocksZoom },
    };
  }

  if (blocksZoom) {
    return {
      category: "mobile",
      id: "mobile",
      label: "Mobile Viewport",
      status: "warn",
      score: 80,
      summary: "Responsive viewport present, but disables pinch-to-zoom accessibility",
      evidence: { viewport: ctx.viewport, hasDeviceWidth, blocksZoom },
    };
  }

  return {
    category: "mobile",
    id: "mobile",
    label: "Mobile Viewport",
    status: "pass",
    score: 100,
    summary: "Valid responsive viewport (width=device-width)",
    evidence: { viewport: ctx.viewport, hasDeviceWidth, blocksZoom },
  };
}
