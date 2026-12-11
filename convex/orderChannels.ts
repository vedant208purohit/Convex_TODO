/**
 * Order channels, aggregator orders and delivery charge rules.
 *
 * Pure helpers and shared validators. No database access here so the same
 * logic can run in Convex functions, in the cashier UI and in unit tests.
 */
import { v, Infer } from "convex/values";

// ----------------------------------------------------
// CHANNEL
// ----------------------------------------------------

export const ORDER_CHANNELS = [
  "pos",
  "captain",
  "qr",
  "online_store",
  "aggregator",
] as const;

export type OrderChannel = (typeof ORDER_CHANNELS)[number];

export const orderChannelValidator = v.union(
  v.literal("pos"),
  v.literal("captain"),
  v.literal("qr"),
  v.literal("online_store"),
  v.literal("aggregator")
);

export const ORDER_CHANNEL_LABELS: Record<OrderChannel, string> = {
  pos: "POS / Cashier",
  captain: "Captain",
  qr: "QR ordering",
  online_store: "Online store",
  aggregator: "Aggregator",
};

/**
 * Maps the many historical `orderSource` spellings onto one channel.
 * An order that carries aggregator details is always an aggregator order.
 */
export function resolveOrderChannel(
  orderSource: string | undefined | null,
  hasAggregator = false
): OrderChannel {
  if (hasAggregator) return "aggregator";
  const s = (orderSource || "").trim().toUpperCase().replace(/[\s_]/g, "-");
  if (!s) return "pos";
  if (s.includes("AGGREGATOR")) return "aggregator";
  if (s.includes("CAPTAIN")) return "captain";
  if (s.includes("QR")) return "qr";
  if (
    s.includes("ONLINE") ||
    s.includes("DIGITAL-STORE") ||
    s.includes("ONLINESTORE")
  ) {
    return "online_store";
  }
  return "pos";
}

// ----------------------------------------------------
// AGGREGATORS
// ----------------------------------------------------

export const aggregatorPlatformValidator = v.object({
  key: v.string(),
  name: v.string(),
  enabled: v.boolean(),
  /** Platform commission in basis points (2250 = 22.5%). */
  commissionBps: v.number(),
});

export type AggregatorPlatform = Infer<typeof aggregatorPlatformValidator>;

export const aggregatorSettingsValidator = v.object({
  platforms: v.array(aggregatorPlatformValidator),
});

export type AggregatorSettings = Infer<typeof aggregatorSettingsValidator>;

/** Stored on an order placed for a delivery platform. Money in minor units. */
export const orderAggregatorValidator = v.object({
  platformKey: v.string(),
  platformName: v.string(),
  externalOrderId: v.string(),
  commissionBps: v.number(),
  commissionAmount: v.number(),
  payoutAmount: v.number(),
});

export type OrderAggregator = Infer<typeof orderAggregatorValidator>;

/** Starting list shown to an owner who has not configured platforms yet. */
export const DEFAULT_AGGREGATOR_PLATFORMS: AggregatorPlatform[] = [
  { key: "swiggy", name: "Swiggy", enabled: false, commissionBps: 2000 },
  { key: "zomato", name: "Zomato", enabled: false, commissionBps: 2000 },
  { key: "ubereats", name: "Uber Eats", enabled: false, commissionBps: 3000 },
  { key: "doordash", name: "DoorDash", enabled: false, commissionBps: 2500 },
  { key: "deliveroo", name: "Deliveroo", enabled: false, commissionBps: 3000 },
  { key: "talabat", name: "Talabat", enabled: false, commissionBps: 2500 },
];

export function normalizePlatformKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 40);
}

export function getAggregatorPlatforms(
  settings: AggregatorSettings | undefined | null
): AggregatorPlatform[] {
  if (!settings || settings.platforms.length === 0) {
    return DEFAULT_AGGREGATOR_PLATFORMS;
  }
  return settings.platforms;
}

export function getEnabledAggregatorPlatforms(
  settings: AggregatorSettings | undefined | null
): AggregatorPlatform[] {
  return getAggregatorPlatforms(settings).filter((p) => p.enabled);
}

/** Validates and cleans an owner-submitted platform list. Throws on bad input. */
export function sanitizeAggregatorSettings(
  input: AggregatorSettings
): AggregatorSettings {
  const seen = new Set<string>();
  const platforms: AggregatorPlatform[] = [];
  for (const p of input.platforms) {
    const name = p.name.trim();
    if (!name) throw new Error("Each delivery platform needs a name.");
    const key = normalizePlatformKey(p.key || name) || normalizePlatformKey(name);
    if (!key) throw new Error(`Platform "${name}" needs a name with letters or digits.`);
    if (seen.has(key)) throw new Error(`Platform "${name}" is listed twice.`);
    if (!Number.isFinite(p.commissionBps) || p.commissionBps < 0 || p.commissionBps > 10000) {
      throw new Error(`Commission for "${name}" must be between 0% and 100%.`);
    }
    seen.add(key);
    platforms.push({
      key,
      name: name.slice(0, 60),
      enabled: p.enabled,
      commissionBps: Math.round(p.commissionBps),
    });
  }
  if (platforms.length > 20) {
    throw new Error("A store can list at most 20 delivery platforms.");
  }
  return { platforms };
}

export function computeAggregatorFinancials(
  orderTotal: number,
  commissionBps: number
): { commissionAmount: number; payoutAmount: number } {
  const total = Math.max(0, Math.round(orderTotal));
  const bps = Math.min(10000, Math.max(0, commissionBps));
  const commissionAmount = Math.round((total * bps) / 10000);
  return { commissionAmount, payoutAmount: total - commissionAmount };
}

// ----------------------------------------------------
// DELIVERY CHARGE
// ----------------------------------------------------

export const deliveryChargeSettingsValidator = v.object({
  mode: v.union(v.literal("none"), v.literal("flat"), v.literal("distance")),
  /** Fee in minor units for "flat" mode, and the fallback for "distance" mode. */
  flatAmount: v.number(),
  /** Distance bands, used in "distance" mode. Sorted by maxKm when saved. */
  distanceBands: v.array(v.object({ maxKm: v.number(), amount: v.number() })),
  /** Orders whose item subtotal reaches this amount deliver free. */
  freeAboveSubtotal: v.optional(v.number()),
});

export type DeliveryChargeSettings = Infer<typeof deliveryChargeSettingsValidator>;

export const DEFAULT_DELIVERY_CHARGE_SETTINGS: DeliveryChargeSettings = {
  mode: "none",
  flatAmount: 0,
  distanceBands: [],
};

export function sanitizeDeliveryChargeSettings(
  input: DeliveryChargeSettings
): DeliveryChargeSettings {
  const isMoney = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100_000_000;
  if (!isMoney(input.flatAmount)) throw new Error("Delivery fee must be zero or more.");
  if (input.freeAboveSubtotal !== undefined && !isMoney(input.freeAboveSubtotal)) {
    throw new Error("Free delivery threshold must be zero or more.");
  }
  if (input.distanceBands.length > 20) throw new Error("Use at most 20 distance bands.");
  const bands = input.distanceBands
    .map((b) => {
      if (!Number.isFinite(b.maxKm) || b.maxKm <= 0 || b.maxKm > 500) {
        throw new Error("Each distance band needs a distance between 0 and 500 km.");
      }
      if (!isMoney(b.amount)) throw new Error("Each distance band needs a fee of zero or more.");
      return { maxKm: b.maxKm, amount: Math.round(b.amount) };
    })
    .sort((a, b) => a.maxKm - b.maxKm);
  if (input.mode === "distance" && bands.length === 0) {
    throw new Error("Add at least one distance band, or choose a flat fee.");
  }
  return {
    mode: input.mode,
    flatAmount: Math.round(input.flatAmount),
    distanceBands: bands,
    freeAboveSubtotal:
      input.freeAboveSubtotal !== undefined ? Math.round(input.freeAboveSubtotal) : undefined,
  };
}

export type DeliveryChargeQuote = {
  amount: number;
  reason: "disabled" | "flat" | "distance" | "distance_unknown" | "out_of_range" | "free_above";
  bandMaxKm?: number;
};

/**
 * Works out the delivery fee for an order. Pure and deterministic.
 * `distanceKm` is undefined when either end has no map location.
 */
export function computeDeliveryCharge(
  settings: DeliveryChargeSettings | undefined | null,
  input: { subTotal: number; distanceKm?: number }
): DeliveryChargeQuote {
  const s = settings ?? DEFAULT_DELIVERY_CHARGE_SETTINGS;
  if (s.mode === "none") return { amount: 0, reason: "disabled" };
  if (s.freeAboveSubtotal !== undefined && s.freeAboveSubtotal > 0 && input.subTotal >= s.freeAboveSubtotal) {
    return { amount: 0, reason: "free_above" };
  }
  if (s.mode === "flat") return { amount: s.flatAmount, reason: "flat" };

  if (input.distanceKm === undefined || !Number.isFinite(input.distanceKm)) {
    return { amount: s.flatAmount, reason: "distance_unknown" };
  }
  const bands = [...s.distanceBands].sort((a, b) => a.maxKm - b.maxKm);
  const band = bands.find((b) => input.distanceKm! <= b.maxKm);
  if (!band) {
    const last = bands[bands.length - 1];
    return { amount: last ? last.amount : s.flatAmount, reason: "out_of_range", bandMaxKm: last?.maxKm };
  }
  return { amount: band.amount, reason: "distance", bandMaxKm: band.maxKm };
}

/** Great-circle distance in km between two coordinates. */
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function distanceBetween(
  from: { latitude?: number; longitude?: number } | null | undefined,
  to: { latitude?: number; longitude?: number } | null | undefined
): number | undefined {
  if (
    from?.latitude === undefined ||
    from?.longitude === undefined ||
    to?.latitude === undefined ||
    to?.longitude === undefined
  ) {
    return undefined;
  }
  return haversineKm(
    { lat: from.latitude, lng: from.longitude },
    { lat: to.latitude, lng: to.longitude }
  );
}
