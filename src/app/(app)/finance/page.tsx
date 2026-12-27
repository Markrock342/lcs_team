import { Suspense } from "react";
import { FinanceView } from "@/components/finance/FinanceView";
import { PageSkeleton } from "@/components/Skeleton";

export default function FinancePage() {
  return <Suspense fallback={<PageSkeleton />}><FinanceView /></Suspense>;
}
