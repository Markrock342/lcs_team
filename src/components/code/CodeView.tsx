"use client";

import { useSearchParams } from "next/navigation";
import { CodeActivity } from "./CodeActivity";
import { RepoBrowser } from "./RepoBrowser";

/** หน้าแรกคือความเคลื่อนไหวล่าสุด ?repo= คือดูไฟล์ของ repository นั้น */
export function CodeView() {
  const repo = useSearchParams().get("repo");
  return repo ? <RepoBrowser key={repo} repo={repo} /> : <CodeActivity />;
}
