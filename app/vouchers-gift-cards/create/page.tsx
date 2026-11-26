import { Suspense } from "react";
import { Metadata } from "next";
import { CreateGiftCardWizard } from "../../components/vouchers/CreateGiftCardWizard";

export const metadata: Metadata = {
  title: "Create Gift Card | PREST POS",
  description: "Create bespoke gastronomic stored-value gift cards and promotional vouchers.",
};

export default function CreateGiftCardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#fbf9f5]">
          <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
            <span className="material-symbols-outlined animate-spin text-[24px]">progress_activity</span>
            <span>Loading Gift Card Wizard...</span>
          </div>
        </div>
      }
    >
      <CreateGiftCardWizard />
    </Suspense>
  );
}
