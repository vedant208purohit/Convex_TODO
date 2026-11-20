import { Suspense } from "react";
import { Metadata } from "next";
import { PosShell } from "@/app/components/PosShell";
import { LoyaltyRuleWizardContainer } from "@/app/components/marketplace/loyalty/LoyaltyRuleWizardContainer";

export const metadata: Metadata = {
  title: "Create Points Rule | PREST POS",
  description:
    "Define offer name, earning action, order scope, thresholds, and limits.",
};

export default function LoyaltyRuleCreatePage() {
  return (
    <PosShell title="Loyalty & Rewards" subtitle="Create Points Rule">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#fff8f5]">
            <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
              <span className="material-symbols-outlined animate-spin text-[24px]">
                progress_activity
              </span>
              <span>Loading Rule Wizard...</span>
            </div>
          </div>
        }
      >
        <LoyaltyRuleWizardContainer />
      </Suspense>
    </PosShell>
  );
}
