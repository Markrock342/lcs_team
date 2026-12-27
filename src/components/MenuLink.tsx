"use client";

import { useState, type ComponentProps } from "react";
import Link from "next/link";

/** ลิงก์เมนู: เริ่มโหลดหน้าเมื่อผู้ใช้ชี้ แตะ หรือโฟกัส จึงไม่โหลดทุกเมนูทิ้งไว้ล่วงหน้า */
export function MenuLink(props: ComponentProps<typeof Link>) {
  const [wanted, setWanted] = useState(false);
  const want = () => setWanted(true);
  return <Link {...props} prefetch={wanted ? true : undefined} onPointerEnter={want} onTouchStart={want} onFocus={want} />;
}
