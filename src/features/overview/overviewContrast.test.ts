import { describe, expect, it } from "vitest";

import overviewStyles from "./overview.css?raw";
import globalStyles from "../../styles.css?raw";

function readCssDeclaration(styles: string, selector: string, property: string): string {
  const selectorIndex = styles.indexOf(selector);
  if (selectorIndex < 0) throw new Error(`Missing CSS selector ${selector}`);

  const openBrace = styles.indexOf("{", selectorIndex + selector.length);
  const closeBrace = styles.indexOf("}", openBrace + 1);
  if (openBrace < 0 || closeBrace < 0) throw new Error(`Incomplete CSS rule for ${selector}`);

  const declarations = styles.slice(openBrace + 1, closeBrace);
  const value = declarations.match(new RegExp(`(?:^|[;\\n])\\s*${property}\\s*:\\s*([^;}]+)`, "i"))?.[1]?.trim();
  if (!value) throw new Error(`Missing ${property} declaration for ${selector}`);
  return value;
}

function relativeLuminance(hex: string): number {
  const channels = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!channels) throw new Error(`Expected a six-digit hex colour, received ${hex}`);

  const linear = channels.slice(1).map(value => {
    const channel = Number.parseInt(value, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const overviewTextCases = [
  { selector: ".overview-start-heading p", background: "#ffffff" },
  { selector: ".overview-start-group-heading p", background: "#ffffff" },
  { selector: ".overview-start-card p", background: "#f9fbfc" },
  { selector: ".overview-next-step-copy small", background: "#f8fbfc" },
  { selector: ".overview-work-heading p", background: "#ffffff" },
  { selector: ".overview-work-card>small", background: "#f9fbfc" },
  { selector: ".overview-work-message", background: "#f9fbfc" },
  { selector: ".overview-attention-heading p", background: "#ffffff" },
  { selector: ".overview-attention-card p", background: "#f9fbfc" },
  { selector: ".overview-attention-footnote", background: "#ffffff" }
] as const;

describe("Overview text contrast", () => {
  it.each(overviewTextCases)("$selector meets the 4.5:1 contrast target for small text", ({ selector, background }) => {
    const foreground = readCssDeclaration(overviewStyles, selector, "color");
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    { selector: ".overview-metric>small", background: "#ffffff" },
    { selector: ".overview-metric>p", background: "#ffffff" }
  ])("$selector meets the 4.5:1 contrast target for small text", ({ selector, background }) => {
    const foreground = readCssDeclaration(globalStyles, selector, "color");
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });
});
