import { Suspense } from "react";
import { Metadata } from "next";
import { VouchersDashboardView } from "../components/vouchers/VouchersDashboardView";

export const metadata: Metadata = {
  title: "Vouchers & Gift Cards | PREST POS",
  description: "Prepaid revenue, customer gift cards, WhatsApp sharing, and POS redemption management.",
};

export default function VouchersPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#fbf9f5]">
          <div className="flex items-center gap-3 text-stone-600 font-sans text-sm">
            <span className="material-symbols-outlined animate-spin text-[24px]">progress_activity</span>
            <span>Loading Vouchers & Gift Cards...</span>
          </div>
        </div>
      }
    >
      <VouchersDashboardView />
    </Suspense>
  );
}
