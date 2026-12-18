"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { PosShell } from "../components/PosShell";
import { api } from "../../convex/_generated/api";

const ItemLibraryView = dynamic(
  () => import("../components/inventory/ItemLibraryView").then((m) => m.ItemLibraryView),
  { ssr: false }
);
const SuppliersView = dynamic(
  () => import("../components/inventory/SuppliersView").then((m) => m.SuppliersView),
  { ssr: false }
);
const PurchaseOrdersView = dynamic(
  () => import("../components/inventory/PurchaseOrdersView").then((m) => m.PurchaseOrdersView),
  { ssr: false }
);
const ItemRecipesView = dynamic(
  () => import("../components/inventory/ItemRecipesView").then((m) => m.ItemRecipesView),
  { ssr: false }
);
const DeadStockView = dynamic(
  () => import("../components/inventory/DeadStockView").then((m) => m.DeadStockView),
  { ssr: false }
);
const StockLedgerView = dynamic(
  () => import("../components/inventory/StockLedgerView").then((m) => m.StockLedgerView),
  { ssr: false }
);

function InventoryContent() {
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab") || "purchaseOrders";

  // Query Organization
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;

  if (organizations === undefined) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 bg-[#fbf9f8]">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-stone-800 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-stone-500 font-medium">Loading Inventory Portal...</p>
        </div>
      </div>
    );
  }

  if (!activeOrg) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 bg-[#fbf9f8]">
        <div className="bg-white border border-[#e7e5e4] rounded-2xl p-8 max-w-md text-center shadow-xs">
          <h2 className="text-xl font-bold text-stone-900">No Active Organization</h2>
          <p className="text-xs text-[#78716c] mt-2">
            Please select or set up an organization to access inventory features.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#fbf9f8]">
      {activeTab === "purchaseOrders" && <PurchaseOrdersView organizationId={activeOrg._id} />}
      {activeTab === "suppliers" && <SuppliersView organizationId={activeOrg._id} />}
      {activeTab === "itemLibrary" && <ItemLibraryView organizationId={activeOrg._id} />}
      {activeTab === "deadStock" && <DeadStockView organizationId={activeOrg._id} />}
      {activeTab === "itemRecipes" && <ItemRecipesView organizationId={activeOrg._id} />}
      {activeTab === "stockLedger" && <StockLedgerView organizationId={activeOrg._id} />}
    </div>
  );
}

export default function InventoryPage() {
  return (
    <PosShell title="Inventory" subtitle="Management Portal">
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center p-12 bg-[#fbf9f8]">
            <div className="w-8 h-8 border-2 border-stone-800 border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <InventoryContent />
      </Suspense>
    </PosShell>
  );
}
