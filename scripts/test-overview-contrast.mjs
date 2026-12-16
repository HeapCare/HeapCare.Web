import { readFileSync } from "node:fs";

const overviewCss = readFileSync("src/features/overview/overview.css", "utf8");
const globalCss = readFileSync("src/styles.css", "utf8");

function readRuleColor(css, selector) {
  const selectorIndex = css.indexOf(selector);
  if (selectorIndex < 0) throw new Error(`Missing CSS selector: ${selector}`);

  const openBrace = css.indexOf("{", selectorIndex + selector.length);
  const closeBrace = css.indexOf("}", openBrace + 1);
  if (openBrace < 0 || closeBrace < 0) throw new Error(`Incomplete CSS rule: ${selector}`);

  const declarations = css.slice(openBrace + 1, closeBrace);
  const color = declarations.match(/(?:^|[;\\n])\\s*color\\s*:\\s*(#[0-9a-f]{6})\\b/i)?.[1];
  if (!color) throw new Error(`Missing six-digit text color in CSS rule: ${selector}`);
  return color;
}

function relativeLuminance(hex) {
  const match = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!match) throw new Error(`Expected a six-digit hex color, received ${hex}`);

  const [red, green, blue] = match.slice(1).map(value => {
    const channel = Number.parseInt(value, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground, background) {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const checks = [
  { css: overviewCss, selector: ".overview-start-heading p", background: "#ffffff" },
  { css: overviewCss, selector: ".overview-start-group-heading p", background: "#ffffff" },
  { css: overviewCss, selector: ".overview-start-card p", background: "#f9fbfc" },
  { css: overviewCss, selector: ".overview-next-step-copy small", background: "#f8fbfc" },
  { css: overviewCss, selector: ".overview-work-heading p", background: "#ffffff" },
  { css: overviewCss, selector: ".overview-work-card>small", background: "#f9fbfc" },
  { css: overviewCss, selector: ".overview-work-message", background: "#f9fbfc" },
  { css: overviewCss, selector: ".overview-attention-heading p", background: "#ffffff" },
  { css: overviewCss, selector: ".overview-attention-card p", background: "#f9fbfc" },
  { css: overviewCss, selector: ".overview-attention-footnote", background: "#ffffff" },
  { css: globalCss, selector: ".overview-metric>small", background: "#ffffff" },
  { css: globalCss, selector: ".overview-metric>p", background: "#ffffff" }
];

for (const check of checks) {
  const foreground = readRuleColor(check.css, check.selector);
  const ratio = contrastRatio(foreground, check.background);
  if (ratio < 4.5) {
    throw new Error(`${check.selector}: ${foreground} on ${check.background} is ${ratio.toFixed(2)}:1 (expected at least 4.5:1)`);
  }
}

console.log(`Overview text contrast passed: ${checks.length} selectors meet the 4.5:1 minimum.`);
