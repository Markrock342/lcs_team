import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadSource } from "./helpers-load-source.ts";

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), "utf8");

test("ปัดขวาส่งขั้นถัดไปเมื่อลากพอ และไม่แย่งการเลื่อนหน้า", () => {
  const { useSwipeRight } = loadSource("src/components/tasks/use-swipe.ts", { react: { useRef: (current: unknown) => ({ current }) } });
  const swipe = (dx: number, dy = 0, pointerType = "touch") => {
    let runs = 0;
    const row = { style: {} as Record<string, string>, setPointerCapture() {} };
    const on = useSwipeRight({ current: row }, () => { runs += 1; });
    on.onPointerDown({ pointerType, isPrimary: true, clientX: 0, clientY: 0 });
    for (const part of [0.25, 0.5, 1]) on.onPointerMove({ clientX: dx * part, clientY: dy * part, pointerId: 1 });
    on.onPointerUp();
    assert.equal(row.style.transform ?? "", "", "แถวต้องกลับที่เดิม");
    return runs;
  };
  assert.equal(swipe(150), 1);
  assert.equal(swipe(45), 0, "ปัดสั้น");
  assert.equal(swipe(-150), 0, "ปัดซ้าย");
  assert.equal(swipe(150, 200), 0, "เลื่อนหน้าลง");
  assert.equal(swipe(150, 0, "mouse"), 0, "เมาส์ใช้ลากข้อความ");
  assert.deepEqual(useSwipeRight({ current: null }, undefined), {}, "ไม่มีสิทธิ์แก้หรือไม่มีขั้นถัดไป");
});

test("ข้อความที่พิมพ์ค้างแยกตามงาน และหายเมื่อส่งแล้ว", () => {
  const { useKeptText } = loadSource("src/hooks/useKeptText.ts", { react: { useState: (init: () => string) => [init(), () => {}] } });
  useKeptText("subtask:a")[1]("ค้าง");
  assert.equal(useKeptText("subtask:a")[0], "ค้าง");
  assert.equal(useKeptText("subtask:b")[0], "");
  useKeptText("subtask:a")[1]("");
  assert.equal(useKeptText("subtask:a")[0], "");
});

test("คนที่แก้งานไม่ได้ไม่มีทางย้ายขั้น", () => {
  const row = read("src/components/tasks/TaskRow.tsx");
  const board = read("src/components/tasks/TaskBoard.tsx");
  assert.match(row, /const step = actions\.canEdit \? nextStep/);
  assert.match(row, /\{actions\.canEdit \? \(\s+<button/);
  assert.match(row, /\{actions\.canEdit && <NextStepButton/);
  assert.match(board, /\{canEdit && <button type="button" aria-haspopup="dialog"/);
  assert.match(board, /\{canEdit && <NextStepButton/);
  assert.match(board, /if \(canEdit && task\) onMove/);
  assert.match(read("src/components/tasks/TaskPanel.tsx"), /task && api\.canEdit && nextStep/);
});

test("ข้อความที่บันทึกไม่ได้รอเจ้าของเลือก ไม่หายเมื่อสลับงาน", () => {
  const field = read("src/components/tasks/DraftField.tsx");
  assert.match(field, /state === "failed" && draft !== null\) unsaved\.set\(keep/);
  assert.match(field, /useRef\(Boolean\(waiting\)\)/);
  const panel = read("src/components/tasks/TaskPanel.tsx");
  assert.equal(panel.match(/<DraftField/g)?.length, panel.match(/keep=\{`\$\{task\.id\}:/g)?.length, "ทุกช่องต้องมีรหัส");
});
