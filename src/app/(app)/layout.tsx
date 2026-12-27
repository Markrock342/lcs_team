import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { PendingAccess } from "@/components/PendingAccess";
import { getNeonAuthContext } from "@/lib/neon/auth";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await getNeonAuthContext({ allowGuest: true });
  // session หมดอายุหรือถูกยกเลิกแล้ว
  if (!auth.ok && auth.status === 401) redirect("/login");
  if (auth.ok && auth.context.profile.role === "guest") {
    return <PendingAccess name={auth.context.profile.display_name} />;
  }

  return <AppShell profile={auth.ok ? auth.context.profile : null}>{children}</AppShell>;
}
