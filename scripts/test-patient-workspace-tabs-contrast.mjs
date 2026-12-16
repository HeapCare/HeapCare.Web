import { readFileSync } from "node:fs";

const css = readFileSync("src/styles.css", "utf8");

function readRuleColor(styles, selectorMarker) {
  const selectorIndex = styles.indexOf(selectorMarker);
  if (selectorIndex < 0) throw new Error(`Missing CSS selector: ${selectorMarker}`);

  const openBrace = styles.lastIndexOf("{", selectorIndex);
  const closeBrace = styles.indexOf("}", openBrace + 1);
  if (openBrace < 0 || closeBrace < 0) throw new Error(`Incomplete CSS rule: ${selectorMarker}`);

  const declarations = styles.slice(openBrace + 1, closeBrace);
  const color = declarations.match(/color\\s*:\\s*(#[0-9a-f]{6})/i)?.[1];
  if (!color) throw new Error(`Missing six-digit text color in CSS rule: ${selectorMarker}`);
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
  { selector: ".patient-workspace-tabs-heading span", background: "#ffffff" },
  { selector: ".patient-workspace-tabs-heading small", background: "#ffffff" },
  { selector: ".patient-workspace-tabs-note", background: "#ffffff" },
  { selector: ".patient-workspace-tab-close {\\n  flex: 0 0 30px;", background: "#f8fafb" },
  { selector: ".patient-workspace-tab-close {\\n  flex: 0 0 30px;", background: "#eef8f6" }
];

for (const check of checks) {
  const foreground = readRuleColor(css, check.selector);
  const ratio = contrastRatio(foreground, check.background);
  if (ratio < 4.5) {
    throw new Error(`${check.selector}: ${foreground} on ${check.background} is ${ratio.toFixed(2)}:1 (expected at least 4.5:1)`);
  }
}

console.log(`Patient workspace tab contrast passed: ${checks.length} selector/surface checks meet the 4.5:1 minimum.`);
