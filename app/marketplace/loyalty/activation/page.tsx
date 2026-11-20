import { Suspense } from "react";
import { Metadata } from "next";
import { PosShell } from "@/app/components/PosShell";
import { LoyaltyActivationView } from "@/app/components/marketplace/loyalty/LoyaltyActivationView";

export const metadata: Metadata = {
  title: "Activate Loyalty & Rewards | PREST POS",
  description: "Step 1 of 2: Activate Loyalty & Rewards and configure onboarding pathway.",
};

export default function LoyaltyActivationPage() {
  return (
    <PosShell title="Marketplace" subtitle="Activate Loyalty & Rewards">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#fff8f5]">
            <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
              <span className="material-symbols-outlined animate-spin text-[24px]">
                progress_activity
              </span>
              <span>Loading Activation...</span>
            </div>
          </div>
        }
      >
        <LoyaltyActivationView />
      </Suspense>
    </PosShell>
  );
}
