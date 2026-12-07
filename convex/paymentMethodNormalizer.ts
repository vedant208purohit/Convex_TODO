/**
 * Authoritative Payment Method Normalizer & Transaction Classifier
 *
 * Maps raw provider payment entities (Razorpay, Stripe, PhonePe) into
 * consistent internal payment-method representations while preserving
 * raw provider-specific instrument details.
 */

export type NormalizedPaymentMethod =
  | "upi"
  | "netbanking"
  | "card"
  | "wallet"
  | "emi"
  | "paylater"
  | "bank_transfer"
  | "emandate"
  | "apple_pay"
  | "google_pay"
  | "link"
  | "unknown";

export interface NormalizedMethodResult {
  paymentMethod: NormalizedPaymentMethod | string;
  providerMethodDetails?: Record<string, any>;
}

/**
 * Normalizes a payment method from an authoritative provider payment entity.
 * Never infers UPI as a fallback when method is missing.
 */
export function normalizeProviderPaymentMethod(
  provider: string,
  rawEntityOrMethod: any
): NormalizedMethodResult {
  const p = (provider || "").toLowerCase().trim();

  if (p === "razorpay") {
    const rawMethod =
      typeof rawEntityOrMethod === "string"
        ? rawEntityOrMethod
        : rawEntityOrMethod?.method;
    const m = (rawMethod || "").toLowerCase().trim();

    const details: Record<string, any> | undefined =
      typeof rawEntityOrMethod === "object" && rawEntityOrMethod !== null
        ? {
            rawMethod: rawEntityOrMethod.method || undefined,
            bank: rawEntityOrMethod.bank || undefined,
            wallet: rawEntityOrMethod.wallet || undefined,
            vpa: rawEntityOrMethod.vpa || undefined,
            card: rawEntityOrMethod.card
              ? {
                  network: rawEntityOrMethod.card.network,
                  type: rawEntityOrMethod.card.type,
                  last4: rawEntityOrMethod.card.last4,
                  issuer: rawEntityOrMethod.card.issuer,
                }
              : undefined,
            acquirerData: rawEntityOrMethod.acquirer_data || undefined,
          }
        : undefined;

    let normalized: string = "unknown";
    if (m === "netbanking" || m === "net_banking" || m === "net banking") {
      normalized = "netbanking";
    } else if (m === "upi") {
      normalized = "upi";
    } else if (m === "card" || m === "cards") {
      normalized = "card";
    } else if (m === "wallet") {
      normalized = "wallet";
    } else if (m === "emi" || m === "cardless_emi") {
      normalized = "emi";
    } else if (m === "paylater") {
      normalized = "paylater";
    } else if (m === "bank_transfer") {
      normalized = "bank_transfer";
    } else if (m === "emandate" || m === "nach") {
      normalized = "emandate";
    } else if (m) {
      normalized = m;
    }

    return {
      paymentMethod: normalized,
      providerMethodDetails: details,
    };
  }

  if (p === "stripe") {
    const rawMethod =
      typeof rawEntityOrMethod === "string"
        ? rawEntityOrMethod
        : rawEntityOrMethod?.payment_method_details?.type ||
          rawEntityOrMethod?.latest_charge?.payment_method_details?.type ||
          rawEntityOrMethod?.payment_method_types?.[0];
    const m = (rawMethod || "").toLowerCase().trim();

    const pmd =
      typeof rawEntityOrMethod === "object" && rawEntityOrMethod !== null
        ? rawEntityOrMethod.payment_method_details ||
          rawEntityOrMethod.latest_charge?.payment_method_details
        : undefined;

    const details: Record<string, any> | undefined = pmd
      ? {
          type: pmd.type,
          card: pmd.card
            ? {
                brand: pmd.card.brand,
                last4: pmd.card.last4,
                funding: pmd.card.funding,
                wallet: pmd.card.wallet?.type,
              }
            : undefined,
        }
      : undefined;

    return {
      paymentMethod: m || "unknown",
      providerMethodDetails: details,
    };
  }

  if (p === "phonepe" || p === "phonepe_gateway") {
    const rawInstrument =
      typeof rawEntityOrMethod === "string"
        ? rawEntityOrMethod
        : rawEntityOrMethod?.paymentInstrument?.type ||
          rawEntityOrMethod?.paymentDetails?.[0]?.paymentMode ||
          rawEntityOrMethod?.paymentMode;
    const m = (rawInstrument || "").toUpperCase().trim();

    let normalized = "unknown";
    if (m.includes("UPI") || m === "INTENT" || m === "QR") {
      normalized = "upi";
    } else if (m.includes("NET_BANKING") || m.includes("NETBANKING")) {
      normalized = "netbanking";
    } else if (m.includes("CARD")) {
      normalized = "card";
    } else if (m.includes("WALLET")) {
      normalized = "wallet";
    } else if (m) {
      normalized = m.toLowerCase();
    }

    const details: Record<string, any> | undefined =
      typeof rawEntityOrMethod === "object" && rawEntityOrMethod !== null
        ? {
            paymentInstrument: rawEntityOrMethod.paymentInstrument || undefined,
            paymentDetails: rawEntityOrMethod.paymentDetails || undefined,
            rawMode: rawInstrument || undefined,
          }
        : undefined;

    return {
      paymentMethod: normalized,
      providerMethodDetails: details,
    };
  }

  return {
    paymentMethod:
      typeof rawEntityOrMethod === "string" && rawEntityOrMethod.trim()
        ? rawEntityOrMethod.toLowerCase().trim()
        : "unknown",
  };
}

/**
 * Checks whether a transaction or webhook payload represents an internal diagnostic
 * or webhook health-check event rather than a real customer payment.
 */
export function isDiagnosticPaymentRecord(record: {
  providerPaymentId?: string;
  customerEmail?: string;
  transactionType?: string;
  reconciliationStatus?: string;
  metadata?: Record<string, any>;
}): boolean {
  if (!record) return false;
  if (
    record.transactionType === "diagnostic" ||
    record.transactionType === "webhook_health_check" ||
    record.reconciliationStatus === "excluded"
  ) {
    return true;
  }
  const pid = (record.providerPaymentId || "").toLowerCase();
  if (pid.startsWith("diag_") || pid.startsWith("pay_diag_")) {
    return true;
  }
  const email = (record.customerEmail || "").toLowerCase().trim();
  if (email === "merchant-test@prest.pos") {
    return true;
  }
  const meta = record.metadata || {};
  if (
    meta.isDiagnostic === true ||
    meta.source === "diagnostic_test_ping" ||
    meta.source === "webhook_health_check"
  ) {
    return true;
  }
  return false;
}
