import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");
const files = (readdirSync(`${root}src`, { recursive: true }) as string[])
  .map((path) => `src/${path.replaceAll("\\", "/")}`)
  .filter((path) => /\.tsx?$/.test(path));
const css = read("src/app/globals.css");

// เอกสาร A4 มีสีและขนาดของตัวเอง · อีโมจิในแชทและข้อความในเอกสารเป็นเนื้อหา ไม่ใช่หน้าตาระบบ
const PAPER = new Set(["src/components/LCSDocumentPreview.tsx", "src/lib/export-pdf.ts"]);
const CONTENT = new Set(["src/lib/chat-emoji.ts", "src/lib/document-kits.ts"]);
const code = (path: string) => read(path).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, "");
const hits = (paths: string[], pattern: RegExp) => paths.flatMap((path) => (code(path).match(pattern) ?? []).map((text) => `${path}: ${text}`));

test("หน้าจอไม่มี emoji หรือสัญลักษณ์แทนไอคอน", () => {
  assert.deepEqual(hits(files.filter((path) => !CONTENT.has(path)), /[\p{Extended_Pictographic}✕✓✔↻⋮→←]/gu), []);
});

// สีแถบเบราว์เซอร์อ่านค่ากลางไม่ได้ จึงยกเว้น layout กับ ThemeProvider
test("สีมาจากค่ากลางเท่านั้น", () => {
  const screens = files.filter((path) => path.endsWith(".tsx") && !PAPER.has(path));
  const palette = /\b(?:bg|text|border|ring|from|to|via|fill|stroke|divide|outline)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
  assert.deepEqual(hits(screens, palette), []);
  assert.deepEqual(hits(screens.filter((path) => !/app\/layout|ThemeProvider/.test(path)), /#[0-9a-fA-F]{6}\b|\brgba?\(/g), []);
});

test("ตัวอักษร 6 ขนาด มุม 3 ค่า ไม่กำหนดเองในหน้า", () => {
  const screens = files.filter((path) => path.endsWith(".tsx") && !PAPER.has(path));
  assert.deepEqual(hits(screens, /\b(?:text-\[\d[^\]]*\]|text-[4-9]xl|rounded(?:-[a-z]+)?-\[[^\]]+\]|shadow-(?:sm|md|lg|xl|2xl)\b|font-(?:bold|black|extrabold|light)\b)/g), []);
  const sizes = new Set([...css.split("@theme inline")[0].matchAll(/--text-[a-z0-9]+: ([\d.]+)rem/g)].map((match) => Number(match[1]) * 16));
  assert.deepEqual([...sizes].sort((a, b) => a - b), [12, 14, 16, 20, 24, 32]);
  const radii = new Set([...css.matchAll(/--radius-[a-z0-9]+: ([\d.]+)rem/g)].map((match) => Number(match[1]) * 16));
  assert.deepEqual([...radii].sort((a, b) => a - b), [6, 10, 16]);
});

test("การเคลื่อนไหวจบใน 300 ms ขาออกไม่ช้ากว่าขาเข้า และหยุดได้", () => {
  const speed = Object.fromEntries([...css.matchAll(/--duration-([a-z]+): (\d+)ms/g)].map((match) => [match[1], Number(match[2])]));
  assert.ok(speed.fast >= 100 && speed.fast <= speed.base && speed.base <= 300);
  const time = (selector: string) => Number(css.match(new RegExp(`${selector.replaceAll(".", "\\.")} \\{ animation: [\\w-]+ (\\d+)ms`))?.[1]);
  for (const layer of [".layer-panel", ".layer-sheet"]) {
    assert.ok(time(layer) <= 300, layer);
    assert.ok(time(`.layer-out ${layer}`) < time(layer), layer);
  }
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s+\*,/);
  assert.doesNotMatch(css.replace(/@keyframes skeleton[\s\S]*?\n/, ""), /linear-gradient|backdrop-filter/);
});

test("สองธีมมีค่ากลางสีชุดเดียวกัน", () => {
  const [dark, light] = css.split('[data-theme="light"]');
  const names = (part: string) => new Set([...part.split("\n}")[0].matchAll(/(--[a-z0-9-]+): #/g)].map((match) => match[1]));
  const night = names(dark);
  // โครงกรมและสีคนใช้ค่าเดียวกันสองธีมได้
  const shared = /^--(rail-(fg|muted)|avatar-\d)$/;
  assert.deepEqual([...night].filter((name) => !names(light).has(name) && !shared.test(name)), []);
  assert.deepEqual([...names(light)].filter((name) => !night.has(name)), []);
});

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test("ตัวอักษรต่างจากพื้นอย่างน้อย 4.5 เท่า และเส้นช่องกรอก 3 เท่า ทั้งสองธีม", () => {
  const [darkPart, lightPart] = css.split('[data-theme="light"]');
  const read = (part: string) => Object.fromEntries([...part.split("\n}")[0].matchAll(/--([a-z0-9-]+): (#[0-9A-Fa-f]{6})/g)].map((match) => [match[1], match[2]]));
  const dark = read(darkPart);
  const pairs: [string, string, number][] = [
    ...["background", "card", "card-hover", "surface-soft", "surface-raised"].flatMap((ground): [string, string, number][] => [["foreground", ground, 4.5], ["muted", ground, 4.5]]),
    ["accent", "card", 4.5], ["accent", "background", 4.5], ["accent", "accent-soft", 4.5], ["on-accent", "accent", 4.5], ["on-accent", "accent-dim", 4.5],
    ["rail-fg", "rail-active", 4.5], ["rail-muted", "rail", 4.5], ["rail-muted", "rail-hover", 4.5], ["badge-fg", "badge", 4.5], ["control-border", "card", 3],
    ...["blue", "slate", "amber", "violet", "green", "red"].map((tone): [string, string, number] => [`status-${tone}-fg`, `status-${tone}-bg`, 4.5]),
  ];
  for (const [theme, values] of [["มืด", dark], ["สว่าง", { ...dark, ...read(lightPart) }]] as const) {
    for (const [front, back, least] of pairs) {
      const [a, b] = [luminance(values[front]), luminance(values[back])].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      assert.ok(ratio >= least, `${theme} ${front} บน ${back} ได้ ${ratio.toFixed(2)}`);
    }
  }
});
