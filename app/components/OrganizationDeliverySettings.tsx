"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { Toast, ToastMessage } from "./Toast";
import { resolveOrganizationCurrency } from "../../lib/constants/countries";
import {
  AggregatorPlatform,
  DeliveryChargeSettings,
  normalizePlatformKey,
} from "../../convex/orderChannels";

type BandDraft = { maxKm: string; amount: string };
type PlatformDraft = { key: string; name: string; enabled: boolean; commission: string };

const toMajor = (minor: number | undefined) =>
  minor === undefined ? "" : (minor / 100).toFixed(2).replace(/\.00$/, "");
const toMinor = (major: string) => Math.round(parseFloat(major || "0") * 100);

const inputClass =
  "w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-stone-950 focus:ring-1 focus:ring-stone-950 focus:outline-none";
const labelClass = "block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1.5";

/**
 * Settings → Delivery: how the store charges for delivery, and which delivery
 * platforms (Swiggy, Zomato, Uber Eats...) the cashier can record orders for.
 */
export function OrganizationDeliverySettings() {
  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;
  const settings = useQuery(
    api.deliverySettings.getDeliverySettings,
    activeOrg ? { organizationId: activeOrg._id } : "skip",
  );
  if (!activeOrg || !settings) {
    return <div className="p-8 text-sm text-stone-500">Loading delivery settings…</div>;
  }
  // Keyed by store so the form starts fresh from saved values when the store changes.
  return (
    <DeliverySettingsForm
      key={activeOrg._id}
      organizationId={activeOrg._id}
      currencySymbol={resolveOrganizationCurrency(activeOrg).symbol}
      initialCharge={settings.deliveryCharge}
      initialPlatforms={settings.aggregatorPlatforms}
      hasStoreLocation={settings.hasStoreLocation}
    />
  );
}

function DeliverySettingsForm({
  organizationId,
  currencySymbol,
  initialCharge,
  initialPlatforms,
  hasStoreLocation,
}: {
  organizationId: Id<"organizations">;
  currencySymbol: string;
  initialCharge: DeliveryChargeSettings;
  initialPlatforms: AggregatorPlatform[];
  hasStoreLocation: boolean;
}) {
  const saveCharge = useMutation(api.deliverySettings.updateDeliveryChargeSettings);
  const savePlatforms = useMutation(api.deliverySettings.updateAggregatorSettings);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [mode, setMode] = useState<DeliveryChargeSettings["mode"]>(initialCharge.mode);
  const [flatAmount, setFlatAmount] = useState(toMajor(initialCharge.flatAmount));
  const [freeAbove, setFreeAbove] = useState(toMajor(initialCharge.freeAboveSubtotal));
  const [bands, setBands] = useState<BandDraft[]>(
    initialCharge.distanceBands.map((b) => ({ maxKm: String(b.maxKm), amount: toMajor(b.amount) })),
  );
  const [platforms, setPlatforms] = useState<PlatformDraft[]>(
    initialPlatforms.map((p) => ({
      key: p.key,
      name: p.name,
      enabled: p.enabled,
      commission: String(p.commissionBps / 100),
    })),
  );
  const [savingCharge, setSavingCharge] = useState(false);
  const [savingPlatforms, setSavingPlatforms] = useState(false);

  const enabledCount = useMemo(() => platforms.filter((p) => p.enabled).length, [platforms]);

  const onSaveCharge = async () => {
        setSavingCharge(true);
    try {
      await saveCharge({
        organizationId: organizationId,
        settings: {
          mode,
          flatAmount: toMinor(flatAmount),
          freeAboveSubtotal: freeAbove.trim() ? toMinor(freeAbove) : undefined,
          distanceBands: bands
            .filter((b) => b.maxKm.trim() !== "")
            .map((b) => ({ maxKm: parseFloat(b.maxKm), amount: toMinor(b.amount) })),
        },
      });
      setToast({ type: "success", message: "Delivery fee saved." });
    } catch (err) {
      setToast({ type: "error", message: cleanError(err, "Could not save the delivery fee.") });
    } finally {
      setSavingCharge(false);
    }
  };

  const onSavePlatforms = async () => {
        setSavingPlatforms(true);
    try {
      await savePlatforms({
        organizationId: organizationId,
        settings: {
          platforms: platforms.map((p) => ({
            key: p.key || normalizePlatformKey(p.name),
            name: p.name,
            enabled: p.enabled,
            commissionBps: Math.round(parseFloat(p.commission || "0") * 100),
          })),
        },
      });
      setToast({ type: "success", message: "Delivery platforms saved." });
    } catch (err) {
      setToast({ type: "error", message: cleanError(err, "Could not save delivery platforms.") });
    } finally {
      setSavingPlatforms(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-4xl">
      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Delivery fee */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-stone-950">Delivery fee</h2>
          <p className="text-xs text-stone-500 mt-1">
            Added to your own delivery orders from the cashier and online store. Delivery platform orders never get this fee.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              { id: "none", title: "No fee", sub: "Delivery is free" },
              { id: "flat", title: "Flat fee", sub: "Same fee on every order" },
              { id: "distance", title: "By distance", sub: "Fee depends on km from the store" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id)}
              className={`text-left rounded-xl px-4 py-3 border transition cursor-pointer ${
                mode === opt.id ? "border-2 border-stone-950 bg-stone-50" : "border-stone-200 hover:bg-stone-50"
              }`}
            >
              <span className="block text-sm font-semibold text-stone-950">{opt.title}</span>
              <span className="block text-[11px] text-stone-500 mt-0.5">{opt.sub}</span>
            </button>
          ))}
        </div>

        {mode !== "none" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass} htmlFor="delivery-flat">
                {mode === "flat" ? `Fee (${currencySymbol})` : `Fee when distance is unknown (${currencySymbol})`}
              </label>
              <input
                id="delivery-flat"
                className={inputClass}
                inputMode="decimal"
                value={flatAmount}
                onChange={(e) => setFlatAmount(e.target.value)}
                placeholder="0"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="delivery-free-above">
                Free delivery above ({currencySymbol}, optional)
              </label>
              <input
                id="delivery-free-above"
                className={inputClass}
                inputMode="decimal"
                value={freeAbove}
                onChange={(e) => setFreeAbove(e.target.value)}
                placeholder="Leave empty for no free delivery"
              />
            </div>
          </div>
        )}

        {mode === "distance" && (
          <div className="space-y-2">
            <span className={labelClass}>Distance bands</span>
            {!hasStoreLocation && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Your store has no map location yet, so every order will use the fee for unknown distance. Add latitude
                and longitude under Settings, Organization.
              </p>
            )}
            {bands.map((b, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-xs text-stone-500 w-16">Up to</span>
                <input
                  className={`${inputClass} max-w-[110px]`}
                  inputMode="decimal"
                  value={b.maxKm}
                  aria-label={`Band ${i + 1} distance in km`}
                  onChange={(e) => setBands((prev) => prev.map((x, j) => (j === i ? { ...x, maxKm: e.target.value } : x)))}
                />
                <span className="text-xs text-stone-500">km, fee {currencySymbol}</span>
                <input
                  className={`${inputClass} max-w-[120px]`}
                  inputMode="decimal"
                  value={b.amount}
                  aria-label={`Band ${i + 1} fee`}
                  onChange={(e) => setBands((prev) => prev.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))}
                />
                <button
                  type="button"
                  className="text-xs text-red-700 hover:underline cursor-pointer"
                  onClick={() => setBands((prev) => prev.filter((_, j) => j !== i))}
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              className="text-xs font-medium text-stone-800 border border-stone-300 rounded-full px-3 py-1 bg-white hover:bg-stone-50 cursor-pointer"
              onClick={() => setBands((prev) => [...prev, { maxKm: "", amount: "" }])}
            >
              + Add band
            </button>
            <p className="text-[11px] text-stone-500">Orders farther than the last band pay the last band&apos;s fee.</p>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={savingCharge}
            onClick={onSaveCharge}
            className="bg-black text-white text-sm font-semibold px-5 py-2 rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {savingCharge ? "Saving…" : "Save delivery fee"}
          </button>
        </div>
      </section>

      {/* Delivery platforms */}
      <section className="bg-white rounded-xl border border-[#e7e5e4] shadow-xs p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-stone-950">Delivery platforms</h2>
            <p className="text-xs text-stone-500 mt-1">
              Turn on the platforms you sell on. The cashier gets a Platform order mode to punch in their orders, and
              reports show your payout after commission.
            </p>
          </div>
          <span className="text-[11px] font-semibold bg-stone-100 text-stone-700 px-2.5 py-1 rounded-full shrink-0">
            {enabledCount} on
          </span>
        </div>

        <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl">
          {platforms.map((p, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <input
                type="checkbox"
                className="w-4 h-4 accent-black cursor-pointer"
                checked={p.enabled}
                aria-label={`Enable ${p.name || "platform"}`}
                onChange={(e) =>
                  setPlatforms((prev) => prev.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))
                }
              />
              <input
                className={`${inputClass} flex-1`}
                value={p.name}
                placeholder="Platform name"
                aria-label="Platform name"
                onChange={(e) => setPlatforms((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
              />
              <div className="flex items-center gap-1.5">
                <input
                  className={`${inputClass} w-20 text-right`}
                  inputMode="decimal"
                  value={p.commission}
                  aria-label={`${p.name} commission percent`}
                  onChange={(e) =>
                    setPlatforms((prev) => prev.map((x, j) => (j === i ? { ...x, commission: e.target.value } : x)))
                  }
                />
                <span className="text-xs text-stone-500">% commission</span>
              </div>
              <button
                type="button"
                className="text-xs text-red-700 hover:underline cursor-pointer"
                onClick={() => setPlatforms((prev) => prev.filter((_, j) => j !== i))}
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            className="text-xs font-medium text-stone-800 border border-stone-300 rounded-full px-3 py-1 bg-white hover:bg-stone-50 cursor-pointer"
            onClick={() => setPlatforms((prev) => [...prev, { key: "", name: "", enabled: true, commission: "20" }])}
          >
            + Add platform
          </button>
          <button
            type="button"
            disabled={savingPlatforms}
            onClick={onSavePlatforms}
            className="bg-black text-white text-sm font-semibold px-5 py-2 rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {savingPlatforms ? "Saving…" : "Save platforms"}
          </button>
        </div>
      </section>
    </div>
  );
}

function cleanError(err: unknown, fallback: string): string {
  const e = err as { data?: { message?: string }; message?: string } | null;
  const raw: string = e?.data?.message || e?.message || "";
  const match = raw.match(/Uncaught Error: (.*?)(\n|$)/);
  return (match ? match[1] : raw) || fallback;
}
