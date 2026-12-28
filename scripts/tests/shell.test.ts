import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadSource } from "./helpers-load-source.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");

test("แยกคีย์บอร์ดบนจอออกจากแถบที่อยู่และการซูม", () => {
  const { keyboardHeight } = loadSource("src/hooks/useKeyboardInset.ts", { react: { useEffect() {} } });
  assert.deepEqual(keyboardHeight(844, { height: 508, offsetTop: 0, scale: 1 }), { open: true, covered: 336 });
  assert.deepEqual(keyboardHeight(844, { height: 508, offsetTop: 336, scale: 1 }), { open: true, covered: 0 });
  assert.equal(keyboardHeight(844, { height: 760, offsetTop: 0, scale: 1 }).open, false);
  assert.equal(keyboardHeight(844, { height: 422, offsetTop: 0, scale: 2 }).open, false);
});

test("ทุกหน้าใช้แถบหัวและกรอบเดียวกัน", () => {
  const pages = ["src/app/(app)", "src/components"].flatMap((folder) =>
    (readdirSync(root + folder, { recursive: true }) as string[]).filter((path) => path.endsWith(".tsx")).map((path) => `${folder}/${path.replaceAll("\\", "/")}`));
  const own = pages.filter((path) => !path.endsWith("mobile-ui.tsx") && /<h1[ >]/.test(read(path)));
  // หน้าสนทนามีหัวของตัวเอง · หน้าข้อความเดียวไม่มีแถบหัว
  assert.deepEqual(own.filter((path) => !/chat|assistant|PendingAccess|\/error|mcp\/approve/i.test(path)), []);
});

test("ออกจากระบบหรือเปลี่ยนผู้ใช้แล้วล้างข้อมูลเดิม", () => {
  const shell = read("src/components/AppShell.tsx");
  assert.match(shell, /event === "SIGNED_OUT" \|\| \(session && session\.user\.id !== userId\)\) \{\s+void clearData\(\);\s+window\.location\.reload\(\);/);
  assert.match(shell, /subscription\.unsubscribe\(\);\s+void clearData\(\);/);
});
