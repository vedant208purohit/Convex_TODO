import { Suspense } from "react";
import { Metadata } from "next";
import { PosShell } from "@/app/components/PosShell";
import { LoyaltyBurnWizardContainer } from "@/app/components/marketplace/loyalty/LoyaltyBurnWizardContainer";

export const metadata: Metadata = {
  title: "Create Burning Reward | PREST POS",
  description:
    "Configure item redemptions, discount rewards, points cost calibration, tier access, and schedule validity.",
};

export default function LoyaltyBurnRewardCreatePage() {
  return (
    <PosShell title="Loyalty & Rewards" subtitle="Create Burning Reward">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#fcf8f6]">
            <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
              <span className="material-symbols-outlined animate-spin text-[24px]">
                progress_activity
              </span>
              <span>Loading Burn Reward Wizard...</span>
            </div>
          </div>
        }
      >
        <LoyaltyBurnWizardContainer />
      </Suspense>
    </PosShell>
  );
}
