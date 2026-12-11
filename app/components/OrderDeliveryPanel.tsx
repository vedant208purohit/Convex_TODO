"use client";

import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";

const STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  pending: { label: "Booking rider", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  open: { label: "Looking for rider", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  accepted: { label: "Rider assigned", tone: "bg-sky-50 text-sky-800 border-sky-200" },
  live: { label: "Out for delivery", tone: "bg-indigo-50 text-indigo-800 border-indigo-200" },
  ended: { label: "Delivered", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  cancelled: { label: "Cancelled", tone: "bg-stone-100 text-stone-600 border-stone-200" },
  failed: { label: "Failed", tone: "bg-red-50 text-red-700 border-red-200" },
};

function cleanError(err: unknown, fallback: string): string {
  const e = err as { data?: { message?: string }; message?: string } | null;
  const raw: string = e?.data?.message || e?.message || "";
  const match = raw.match(/Uncaught Error: (.*?)(\n|$)/);
  return (match ? match[1] : raw) || fallback;
}

/**
 * Delivery panel on the order screen: shows the platform for aggregator orders,
 * and lets admins or cashiers assign an in-house rider or book Porter.
 */
export function OrderDeliveryPanel({
  orderId,
  formatMoney,
}: {
  orderId: Id<"orders">;
  formatMoney: (minor: number) => string;
}) {
  const panel = useQuery(api.orderDelivers.getOrderDeliveryPanel, { orderId });
  const assignRider = useMutation(api.orderDelivers.assignInhouseRider);
  const updateInhouse = useMutation(api.orderDelivers.updateInhouseDeliveryStatus);
  const unassignRider = useMutation(api.orderDelivers.unassignInhouseRider);
  const cancelPorter = useAction(api.orderDelivers.cancelPorterDispatch);
  const dispatchPorter = useAction(api.orderDelivers.dispatchOrderViaPorter);

  const [riderName, setRiderName] = useState("");
  const [riderPhone, setRiderPhone] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!panel) return null;

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      const result = (await fn()) as { success?: boolean; error?: string } | null | undefined;
      if (result && result.success === false && result.error) setError(result.error);
    } catch (err) {
      setError(cleanError(err, "Something went wrong. Try again."));
    } finally {
      setBusy(null);
    }
  };

  if (panel.isAggregator && panel.aggregator) {
    const a = panel.aggregator;
    return (
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-6" data-purpose="delivery-panel">
        <h2 className="text-[20px] font-semibold text-[#0c0a09]">{a.platformName} order</h2>
        <p className="text-xs text-[#7a716b] mt-0.5">The platform collects payment and assigns its own rider.</p>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4 text-sm">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#7a716b]">Platform order ID</dt>
            <dd className="font-mono mt-0.5">{a.externalOrderId}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#7a716b]">Commission</dt>
            <dd className="mt-0.5">
              {formatMoney(a.commissionAmount)} ({a.commissionBps / 100}%)
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#7a716b]">Expected payout</dt>
            <dd className="mt-0.5 font-semibold">{formatMoney(a.payoutAmount)}</dd>
          </div>
        </dl>
      </section>
    );
  }

  const active = panel.active;
  const status = active ? STATUS_LABELS[active.status] : null;
  const disabledReason = !panel.porterConfigured
    ? "Porter is not connected for this store."
    : !panel.porterReady
      ? `Porter needs: ${panel.porterMissing.join(", ")}.`
      : null;

  return (
    <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-6 space-y-4" data-purpose="delivery-panel">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-semibold text-[#0c0a09]">Delivery</h2>
          {panel.deliveryInstructions && (
            <p className="text-xs text-[#7a716b] mt-0.5">Rider note: {panel.deliveryInstructions}</p>
          )}
        </div>
        {status && (
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${status.tone}`}>{status.label}</span>
        )}
      </div>

      {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {active ? (
        <div className="space-y-3">
          <div className="text-sm text-[#0c0a09]">
            {active.provider === "porter" ? "Porter" : "In-house rider"}
            {active.partnerInfo?.name ? ` · ${active.partnerInfo.name}` : ""}
            {active.partnerInfo?.phone ? ` · ${active.partnerInfo.phone}` : ""}
            {active.partnerInfo?.vehicleNumber ? ` · ${active.partnerInfo.vehicleNumber}` : ""}
            {active.fare ? ` · fare ${formatMoney(active.fare)}` : ""}
          </div>
          <div className="flex flex-wrap gap-2">
            {active.trackingUrl && (
              <a
                href={active.trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold border border-stone-300 rounded-lg px-3 py-2 hover:bg-stone-50"
              >
                Track rider
              </a>
            )}
            {panel.canDispatch && active.provider === "internal" && active.status === "accepted" && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => run("live", () => updateInhouse({ deliveryId: active._id, status: "live" }))}
                className="text-xs font-semibold bg-black text-white rounded-lg px-3 py-2 disabled:opacity-50 cursor-pointer"
              >
                Picked up
              </button>
            )}
            {panel.canDispatch && active.provider === "internal" && active.status === "live" && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => run("ended", () => updateInhouse({ deliveryId: active._id, status: "ended" }))}
                className="text-xs font-semibold bg-black text-white rounded-lg px-3 py-2 disabled:opacity-50 cursor-pointer"
              >
                Delivered
              </button>
            )}
            {panel.canDispatch && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  run("cancel", () =>
                    active.provider === "porter"
                      ? cancelPorter({ deliveryId: active._id })
                      : unassignRider({ deliveryId: active._id }),
                  )
                }
                className="text-xs font-semibold border border-red-200 text-red-700 rounded-lg px-3 py-2 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
              >
                {active.provider === "porter" ? "Cancel Porter booking" : "Unassign rider"}
              </button>
            )}
          </div>
        </div>
      ) : panel.canDispatch ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-stone-200 rounded-xl p-4 space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">Own rider</span>
            <input
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
              placeholder="Rider name"
              value={riderName}
              onChange={(e) => setRiderName(e.target.value)}
            />
            <input
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
              placeholder="Rider phone (optional)"
              value={riderPhone}
              onChange={(e) => setRiderPhone(e.target.value)}
            />
            <button
              type="button"
              disabled={busy !== null || !riderName.trim()}
              onClick={() =>
                run("assign", async () => {
                  await assignRider({ orderId, riderName, riderPhone: riderPhone || undefined });
                  setRiderName("");
                  setRiderPhone("");
                })
              }
              className="w-full text-xs font-semibold bg-black text-white rounded-lg px-3 py-2 disabled:opacity-50 cursor-pointer"
            >
              {busy === "assign" ? "Assigning…" : "Assign rider"}
            </button>
          </div>
          <div className="border border-stone-200 rounded-xl p-4 space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">Porter</span>
            <p className="text-xs text-stone-500">Books a Porter rider from your store to the customer&apos;s map location.</p>
            {disabledReason && <p className="text-xs text-amber-800">{disabledReason}</p>}
            <button
              type="button"
              disabled={busy !== null || disabledReason !== null}
              onClick={() => run("porter", () => dispatchPorter({ orderId }))}
              className="w-full text-xs font-semibold bg-black text-white rounded-lg px-3 py-2 disabled:opacity-50 cursor-pointer"
            >
              {busy === "porter" ? "Booking…" : "Book Porter rider"}
            </button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-stone-500">No rider assigned yet.</p>
      )}

      {panel.history.length > (active ? 1 : 0) && (
        <details className="text-xs text-stone-600">
          <summary className="cursor-pointer">Earlier attempts</summary>
          <ul className="mt-2 space-y-1">
            {panel.history
              .filter((h) => h._id !== active?._id)
              .map((h) => (
                <li key={h._id}>
                  {new Date(h.createdAt).toLocaleString()} · {h.provider === "porter" ? "Porter" : "In-house"} ·{" "}
                  {STATUS_LABELS[h.status]?.label || h.status}
                  {h.failureReason ? ` · ${h.failureReason}` : ""}
                </li>
              ))}
          </ul>
        </details>
      )}
    </section>
  );
}
