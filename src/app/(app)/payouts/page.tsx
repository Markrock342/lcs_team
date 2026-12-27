import { redirect } from "next/navigation";

/** บัญชีรับโอนย้ายไปอยู่ในหน้าการเงินแล้ว ลิงก์เดิมยังใช้ได้ */
export default function Page() {
  redirect("/finance?tab=banks");
}
