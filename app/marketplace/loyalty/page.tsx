import { Suspense } from "react";
import { Metadata } from "next";
import { PosShell } from "@/app/components/PosShell";
import { LoyaltyDashboardView } from "@/app/components/marketplace/loyalty/LoyaltyDashboardView";

export const metadata: Metadata = {
  title: "Loyalty & Rewards Hub | PREST POS",
  description: "Monitor active rewards campaigns, customer points balances, and real-time dining redemptions.",
};

export default function LoyaltyMarketplacePage() {
  return (
    <PosShell title="Marketplace" subtitle="Loyalty & Rewards Hub">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#fdf8f7]">
            <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
              <span className="material-symbols-outlined animate-spin text-[24px]">
                progress_activity
              </span>
              <span>Loading Loyalty Hub...</span>
            </div>
          </div>
        }
      >
        <LoyaltyDashboardView />
      </Suspense>
    </PosShell>
  );
}
