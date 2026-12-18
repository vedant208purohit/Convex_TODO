/**
 * Client-side helpers for scanning a customer's "My QR" at the web cashier.
 *
 * The QR (shown in the pos-user ordering page) carries `PRESTCQR1.<token>`, or a
 * URL with it as `?cqr=`. The cashier sends the raw text to
 * `customerQr.resolveCustomerQr`, which does the real validation; these helpers
 * only decide whether a scan looks like a customer QR and turn the result into
 * the cashier form's fields.
 */

export const CUSTOMER_QR_PREFIX = "PRESTCQR1.";

/** True when the scanned text looks like a customer QR (bare payload or URL). */
export function looksLikeCustomerQr(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return raw.trim().includes(CUSTOMER_QR_PREFIX);
}

/**
 * Splits a stored customer phone into the local number the cashier form
 * expects, dropping a leading country code ("919876543210" -> "9876543210").
 */
export function toLocalPhone(
  phone: string | null | undefined,
  countryCode: string | null | undefined,
): string {
  const digits = String(phone || "").replace(/\D/g, "");
  const cc = String(countryCode || "").replace(/\D/g, "");
  if (cc && digits.length > 10 && digits.startsWith(cc)) {
    return digits.slice(cc.length);
  }
  return digits;
}

/** Normalises a dial code to "+NN" form, or returns undefined. */
export function toDialCode(countryCode: string | null | undefined): string | undefined {
  const digits = String(countryCode || "").replace(/\D/g, "");
  return digits ? `+${digits}` : undefined;
}

export const CUSTOMER_QR_STATUS_MESSAGES: Record<string, string> = {
  invalid:
    "This isn't a Prest customer QR. Ask the guest to open My QR in the ordering page.",
  expired: "This QR has expired. Ask the guest to refresh My QR and scan again.",
  not_found: "No customer profile found for this QR.",
};

/**
 * Detects input from a USB / Bluetooth handheld scanner in keyboard ("HID")
 * mode. Those scanners type the QR text as very fast keystrokes followed by
 * Enter (or Tab). A person typing can't keep up that pace for 30+ characters,
 * so a burst that contains the customer QR prefix is treated as a scan.
 */
export class KeyboardWedgeBuffer {
  private buffer = "";
  private lastAt = 0;

  constructor(
    /** Max gap between two scanner keystrokes, in ms. */
    private readonly maxGapMs = 100,
  ) {}

  /** Current buffered text (for tests / debugging). */
  get value(): string {
    return this.buffer;
  }

  /** True once the burst so far is clearly a customer QR in progress. */
  get isCapturingCustomerQr(): boolean {
    return this.buffer.includes(CUSTOMER_QR_PREFIX);
  }

  reset(): void {
    this.buffer = "";
    this.lastAt = 0;
  }

  /**
   * Feeds one keydown. Returns the scanned payload when a burst ends with
   * Enter/Tab and contains a customer QR; otherwise null.
   */
  push(key: string | undefined, at: number): string | null {
    if (typeof key !== "string") return null;
    if (this.lastAt && at - this.lastAt > this.maxGapMs) {
      this.buffer = "";
    }
    this.lastAt = at;

    if (key === "Enter" || key === "Tab") {
      const text = this.buffer.trim();
      this.buffer = "";
      const start = text.indexOf(CUSTOMER_QR_PREFIX);
      if (start < 0) return null;
      // Keep a URL form intact; otherwise drop anything typed before the prefix.
      const urlStart = text.search(/https?:\/\//i);
      if (urlStart >= 0 && urlStart < start) return text.slice(urlStart);
      return text.slice(start);
    }

    if (key.length === 1) {
      this.buffer += key;
      if (this.buffer.length > 512) this.buffer = this.buffer.slice(-512);
    }
    // Modifier keys (Shift etc.) are ignored but still count as activity.
    return null;
  }
}
