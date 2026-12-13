/**
 * Link printed on table / queue QR codes.
 *
 *   https://get-prest.com/r/{storeSlug}/{menu|booking}?qr_id=...&type=...&table_id=...
 *
 * One QR for every phone: iPhone/iPad open the Prest App Clip (or the Prest
 * app when installed), Android opens the Prest app via App Links when
 * installed, and everything else is redirected by get-prest.com to
 * https://{storeSlug}.get-prest.com/{menu|booking}. Apple does not allow
 * wildcard App Clip domains, so the QR must use this fixed host rather than
 * the store's own subdomain. Served by pos-master (lib/appLinks.ts).
 */
export const DEFAULT_QR_LINK_BASE = "https://get-prest.com/r";

export interface GuestQrLinkOptions {
  slug: string;
  qrType?: string; // DineIn | TakeAway | Delivery | Queue
  params?: Record<string, string | number | undefined | null>;
  /** Point the QR at {slug}.dev.get-prest.com instead of production. */
  devStore?: boolean;
  base?: string;
}

export function qrSectionForType(qrType?: string): "menu" | "booking" {
  return (qrType || "").toLowerCase() === "queue" ? "booking" : "menu";
}

export function buildGuestQrLink({
  slug,
  qrType,
  params = {},
  devStore = false,
  base,
}: GuestQrLinkOptions): string {
  const cleanSlug = (slug || "").trim().toLowerCase();
  const root = (
    base ||
    (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_QR_LINK_BASE_URL : "") ||
    DEFAULT_QR_LINK_BASE
  )
    .trim()
    .replace(/\/+$/, "");

  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (key === "store" || key === "env") continue;
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      search.set(key, String(val).trim());
    }
  }
  if (qrType) search.set("type", qrType);
  if (devStore) search.set("env", "dev");

  const qs = search.toString();
  return `${root}/${encodeURIComponent(cleanSlug)}/${qrSectionForType(qrType)}${qs ? `?${qs}` : ""}`;
}

/** True when the storefront this dashboard points at is a dev store. */
export function isDevStorefront(storefrontUrl: string): boolean {
  try {
    const host = new URL(storefrontUrl).hostname;
    return host === "localhost" || host.includes(".dev.") || host.startsWith("dev-") || host.includes(".dev-");
  } catch {
    return false;
  }
}
