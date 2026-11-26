import { Suspense } from "react";
import { Metadata } from "next";
import { PosShell } from "@/app/components/PosShell";
import { LoyaltySettingsView } from "@/app/components/marketplace/loyalty/LoyaltySettingsView";

export const metadata: Metadata = {
  title: "Set Points Redemption Rules | PREST POS",
  description: "Configure burn thresholds, order protection caps, and cashier stacking rules across POS terminals.",
};

export default function LoyaltySettingsPage() {
  return (
    <PosShell title="Settings" subtitle="Points Redemption Rules">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#fdf8f7]">
            <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
              <span className="material-symbols-outlined animate-spin text-[24px]">
                progress_activity
              </span>
              <span>Loading Loyalty Settings...</span>
            </div>
          </div>
        }
      >
        <LoyaltySettingsView />
      </Suspense>
    </PosShell>
  );
}

