import { Suspense } from "react";
import { Metadata } from "next";
import { PosShell } from "@/app/components/PosShell";
import { LoyaltyBurnRewardPerformanceView } from "@/app/components/marketplace/loyalty/LoyaltyBurnRewardPerformanceView";

export const metadata: Metadata = {
  title: "Burning Reward Analytics | PREST POS",
  description:
    "Real-time redemption velocity, customer activity ledger, and channel analytics for burning rewards.",
};

export default function LoyaltyBurnRewardPerformancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <PosShell title="Engagement" subtitle="Loyalty & Rewards">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#fcf8f6]">
            <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
              <span className="material-symbols-outlined animate-spin text-[24px]">
                progress_activity
              </span>
              <span>Loading Burning Reward Analytics...</span>
            </div>
          </div>
        }
      >
        <BurnPerformanceWrapper paramsPromise={params} />
      </Suspense>
    </PosShell>
  );
}

async function BurnPerformanceWrapper({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const { id } = await paramsPromise;
  return <LoyaltyBurnRewardPerformanceView rewardId={id} />;
}
