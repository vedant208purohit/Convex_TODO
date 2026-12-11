"use client";

import type { AggregatorPlatform, DeliveryChargeQuote } from "../../convex/orderChannels";
import { computeAggregatorFinancials } from "../../convex/orderChannels";

export type CashierDeliveryAddress = {
  addressLine1: string;
  landmark?: string;
  city: string;
  zipCode: string;
  label?: string;
  latitude?: number;
  longitude?: number;
};

const inputClass =
  "w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs text-stone-900 focus:border-stone-950 focus:ring-1 focus:ring-stone-950 focus:outline-none transition";
const labelClass = "block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1.5";

/**
 * Reads "12.97, 77.59" or a Google Maps link (…/@12.97,77.59,… or ?q=12.97,77.59).
 * Returns undefined when nothing usable is found.
 */
export function parseMapLocation(input: string): { latitude: number; longitude: number } | undefined {
  const text = input.trim();
  if (!text) return undefined;
  const patterns = [/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const latitude = parseFloat(m[1]);
      const longitude = parseFloat(m[2]);
      if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return { latitude, longitude };
    }
  }
  return undefined;
}

export function describeDeliveryQuote(quote: DeliveryChargeQuote, distanceKm?: number): string {
  const km = distanceKm !== undefined ? `${distanceKm.toFixed(1)} km` : undefined;
  switch (quote.reason) {
    case "disabled":
      return "No delivery fee set for this store";
    case "flat":
      return "Flat delivery fee";
    case "free_above":
      return "Free delivery on this order size";
    case "distance":
      return `${km} from store (up to ${quote.bandMaxKm} km band)`;
    case "out_of_range":
      return `${km} from store, beyond the last band`;
    case "distance_unknown":
      return "Add a map location to price by distance";
  }
}

export function CashierDeliveryDetails(props: {
  address: CashierDeliveryAddress | undefined;
  defaultCity: string;
  mapLocationText: string;
  instructions: string;
  customerContact: string;
  feeLabel: string;
  feeDescription: string;
  onAddressChange: (address: CashierDeliveryAddress) => void;
  onMapLocationTextChange: (text: string) => void;
  onInstructionsChange: (text: string) => void;
}) {
  const addr: CashierDeliveryAddress = props.address ?? {
    addressLine1: "",
    landmark: "",
    city: props.defaultCity,
    zipCode: "",
  };
  const update = (patch: Partial<CashierDeliveryAddress>) => props.onAddressChange({ ...addr, ...patch });
  const parsed = parseMapLocation(props.mapLocationText);

  return (
    <div className="mt-6 bg-[#fdf8f7] border border-[#eadfd6] rounded-xl p-6 space-y-5" data-purpose="delivery-details-card">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">Delivery Details</span>
        <span className="text-[11px] text-stone-600">Contact: {props.customerContact || "add customer phone above"}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="delivery-address-line1">
            Address
          </label>
          <input
            id="delivery-address-line1"
            className={inputClass}
            placeholder="Flat / house no., street"
            value={addr.addressLine1}
            onChange={(e) => update({ addressLine1: e.target.value })}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="delivery-landmark">
            Landmark
          </label>
          <input
            id="delivery-landmark"
            className={inputClass}
            placeholder="Optional"
            value={addr.landmark || ""}
            onChange={(e) => update({ landmark: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass} htmlFor="delivery-city">
              City
            </label>
            <input id="delivery-city" className={inputClass} value={addr.city} onChange={(e) => update({ city: e.target.value })} />
          </div>
          <div>
            <label className={labelClass} htmlFor="delivery-zip">
              PIN / ZIP
            </label>
            <input id="delivery-zip" className={inputClass} value={addr.zipCode} onChange={(e) => update({ zipCode: e.target.value })} />
          </div>
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="delivery-map-location">
            Map location (optional)
          </label>
          <input
            id="delivery-map-location"
            className={inputClass}
            placeholder="Paste a Google Maps link or type 12.9716, 77.5946"
            value={props.mapLocationText}
            onChange={(e) => {
              props.onMapLocationTextChange(e.target.value);
              const loc = parseMapLocation(e.target.value);
              update({ latitude: loc?.latitude, longitude: loc?.longitude });
            }}
          />
          <p className="text-[11px] mt-1 text-stone-500">
            {props.mapLocationText.trim() && !parsed
              ? "Could not read a location from this. Use a Maps link or latitude, longitude."
              : "Needed to price by distance and to book a Porter rider."}
          </p>
        </div>
      </div>

      <div className="bg-white border border-stone-200 rounded-lg p-3.5 flex items-center justify-between">
        <div>
          <span className="text-[10px] font-semibold text-stone-500 uppercase tracking-wider block">Delivery fee</span>
          <p className="text-[11px] text-stone-500 mt-0.5">{props.feeDescription}</p>
        </div>
        <span className="font-serif text-xl font-bold text-stone-950">{props.feeLabel}</span>
      </div>

      <div>
        <label className={labelClass} htmlFor="delivery-notes">
          Delivery Instructions for Rider
        </label>
        <input
          id="delivery-notes"
          type="text"
          className={inputClass}
          placeholder="Ring doorbell twice, leave at reception desk if unavailable..."
          value={props.instructions}
          onChange={(e) => props.onInstructionsChange(e.target.value)}
        />
      </div>
      <p className="text-[11px] text-stone-500">You can assign a rider or book Porter from the order screen after placing the order.</p>
    </div>
  );
}

export function CashierAggregatorDetails(props: {
  platforms: AggregatorPlatform[];
  platformKey: string;
  externalOrderId: string;
  orderTotalPaise: number;
  formatMoney: (paise: number) => string;
  onPlatformChange: (key: string) => void;
  onExternalOrderIdChange: (id: string) => void;
}) {
  const platform = props.platforms.find((p) => p.key === props.platformKey);
  const split = platform ? computeAggregatorFinancials(props.orderTotalPaise, platform.commissionBps) : null;

  return (
    <div className="mt-6 bg-[#fdf8f7] border border-[#eadfd6] rounded-xl p-6 space-y-5" data-purpose="aggregator-details-card">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">Delivery Platform Order</span>

      <div>
        <span className={labelClass}>Platform</span>
        <div className="flex flex-wrap gap-2">
          {props.platforms.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => props.onPlatformChange(p.key)}
              className={`px-4 py-2 rounded-full text-xs font-semibold border transition cursor-pointer ${
                p.key === props.platformKey ? "bg-black text-white border-black" : "bg-white text-stone-800 border-stone-300 hover:bg-stone-50"
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className={labelClass} htmlFor="aggregator-order-id">
          Platform order ID
        </label>
        <input
          id="aggregator-order-id"
          className={`${inputClass} font-mono`}
          placeholder="As shown on the platform tablet or app"
          value={props.externalOrderId}
          maxLength={64}
          onChange={(e) => props.onExternalOrderIdChange(e.target.value)}
        />
      </div>

      {platform && split && (
        <div className="grid grid-cols-3 gap-3">
          <Metric label="Order total" value={props.formatMoney(props.orderTotalPaise)} />
          <Metric label={`Commission (${platform.commissionBps / 100}%)`} value={`-${props.formatMoney(split.commissionAmount)}`} />
          <Metric label="Your payout" value={props.formatMoney(split.payoutAmount)} />
        </div>
      )}
      <p className="text-[11px] text-stone-500">
        The platform collects payment and sends its own rider, so no tender or delivery fee is needed.
      </p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-stone-200 rounded-lg p-3">
      <span className="text-[10px] font-semibold text-stone-500 uppercase tracking-wider block">{label}</span>
      <span className="font-serif text-lg font-bold text-stone-950">{value}</span>
    </div>
  );
}
