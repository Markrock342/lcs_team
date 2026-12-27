import { redirect } from "next/navigation";

/** เอกสารการเงินย้ายไปอยู่ในหน้าการเงินแล้ว ลิงก์เดิมยังใช้ได้ */
export default function Page() {
  redirect("/finance?tab=documents");
}
