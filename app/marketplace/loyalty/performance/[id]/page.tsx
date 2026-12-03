import { Suspense } from "react";
import { Metadata } from "next";
import { PosShell } from "@/app/components/PosShell";
import { LoyaltyOfferPerformanceView } from "@/app/components/marketplace/loyalty/LoyaltyOfferPerformanceView";

export const metadata: Metadata = {
  title: "Offer Performance & Analytics | PREST POS",
  description: "Real-time analytics, customer activity ledger, and performance metrics for loyalty points offers.",
};

export default function LoyaltyOfferPerformanceIdPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <PosShell title="Engagement" subtitle="Loyalty & Rewards">
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#fdf8f7]">
            <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
              <span className="material-symbols-outlined animate-spin text-[24px]">
                progress_activity
              </span>
              <span>Loading Offer Performance...</span>
            </div>
          </div>
        }
      >
        <PerformanceWrapper paramsPromise={params} />
      </Suspense>
    </PosShell>
  );
}

async function PerformanceWrapper({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const { id } = await paramsPromise;
  return <LoyaltyOfferPerformanceView initialOfferId={id} />;
}
