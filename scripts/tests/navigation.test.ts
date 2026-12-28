import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadSource } from "./helpers-load-source.ts";

const nav = loadSource("src/lib/nav.ts", {});
const { hasPermission } = loadSource("src/lib/permissions.ts", {});
type Item = { href: string; label: string };
const root = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const canOf = (role: string) => (permission: string) => hasPermission(role, permission);
const hrefs = (items: Item[]) => items.map((item) => item.href);

test("เมนูหลักมี 6 เมนู เพิ่มเติมมี 2 และแถบล่างมือถือมี 5 ช่อง", () => {
  assert.deepEqual(hrefs(nav.MAIN_NAV), ["/today", "/tasks", "/clients", "/code", "/chat", "/assistant"]);
  assert.deepEqual(hrefs(nav.EXTRA_NAV), ["/finance", "/schedule"]);
  assert.deepEqual(hrefs(nav.MOBILE_NAV), ["/today", "/tasks", "/clients", "/chat", "/more"]);
  assert.deepEqual(hrefs(nav.MORE_NAV), ["/code", "/assistant", "/finance", "/schedule"]);
});

test("ทุกหน้าสว่างได้เมนูเดียว", () => {
  const side = [...nav.MAIN_NAV, ...nav.EXTRA_NAV];
  assert.equal(nav.activeHref("/clients/abc", side), "/clients");
  assert.equal(nav.activeHref("/settings", side), undefined);
  assert.equal(nav.activeHref("/tasks", nav.MOBILE_NAV), "/tasks");
  for (const path of ["/code", "/finance", "/schedule", "/settings", "/more"]) assert.equal(nav.activeHref(path, nav.MOBILE_NAV), "/more", path);
  assert.equal(nav.activeHref("/tasksomething", side), undefined);
});

test("การเงินเห็นเฉพาะแอดมิน บัญชี PM เซลส์", () => {
  for (const [role, visible] of [["admin", true], ["accounting", true], ["pm", true], ["sale", true], ["backend", false], ["frontend", false], ["design", false]] as const) {
    assert.equal(hrefs(nav.filterNavByAccess(nav.EXTRA_NAV, canOf(role))).includes("/finance"), visible, role);
  }
});

test("หน้าที่ซ่อนจากเมนูยังเปิดได้และมีชื่อหน้า", () => {
  for (const item of nav.ALL_APP_PATHS as Item[]) {
    assert.ok(existsSync(root(`src/app/(app)${item.href}/page.tsx`)), item.href);
    assert.equal(nav.navItemFor(`${item.href}/x`).label, item.label);
  }
});

test("ชื่อเมนูตรงกับชื่อหัวหน้าเพจ", () => {
  const files: Record<string, string> = {
    "/today": "../../components/today/TodayView.tsx", "/tasks": "../../components/tasks/TasksView.tsx", "/clients": "../../components/projects/ProjectsView.tsx",
    "/code": "../../components/code/CodeActivity.tsx", "/finance": "../../components/finance/FinanceView.tsx", "/schedule": "../../components/schedule/ScheduleView.tsx",
    "/notifications": "notifications/page.tsx", "/team": "team/page.tsx",
  };
  for (const [href, file] of Object.entries(files)) {
    assert.ok(readFileSync(root(`src/app/(app)/${file}`), "utf8").includes(`title="${nav.navItemFor(href).label}"`), href);
  }
});

test("ทุกเมนูมีไอคอนของตัวเองและใช้สีโครงชุดเดียวครบสองธีม", () => {
  const items = [...nav.MAIN_NAV, ...nav.EXTRA_NAV] as (Item & { icon: unknown })[];
  assert.equal(new Set(items.map((item) => item.icon)).size, items.length);
  const css = readFileSync(root("src/app/globals.css"), "utf8");
  for (const name of ["rail", "rail-hover", "rail-active", "rail-line"]) assert.equal(css.split(`  --${name}: #`).length - 1, 2, name);
  assert.doesNotMatch(css, /--menu-|data-tone/);
});
