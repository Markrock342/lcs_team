import { Suspense } from "react";
import { SettingsView } from "@/components/settings/SettingsView";
import { ListSkeleton } from "@/components/Skeleton";

export default function SettingsPage() {
  return <Suspense fallback={<div className="p-4 lg:p-6"><ListSkeleton rows={7} label="กำลังเปิดตั้งค่า" /></div>}><SettingsView /></Suspense>;
}
