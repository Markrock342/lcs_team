import { createClient } from "@/lib/supabase/client";

/** ออกจากระบบแล้วโหลดหน้าใหม่ทั้งหน้า เพื่อล้างข้อมูลที่ค้างในหน่วยความจำ */
export async function signOutAndLeave() {
  try {
    await createClient().auth.signOut();
  } finally {
    window.location.replace("/login");
  }
}
