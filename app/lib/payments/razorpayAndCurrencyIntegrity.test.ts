import { describe, it, expect } from "vitest";
import {
  normalizeProviderPaymentMethod,
  isDiagnosticPaymentRecord,
} from "../../../convex/paymentMethodNormalizer";
import {
  resolveOrganizationCurrency,
  validateGatewayCurrencySupport,
  toMinorUnits,
  fromMinorUnits,
  formatCurrencyMinor,
} from "./currency";

describe("Razorpay Transaction Classification, Method Normalization & Multi-Currency Suite", () => {
  describe("1. Diagnostic & Unexpected Transaction Filtering", () => {
    it("identifies diagnostic webhook pings (merchant-test@prest.pos / pay_diag_ / diagnostic_test_ping)", () => {
      expect(
        isDiagnosticPaymentRecord({
          providerPaymentId: "pay_diag_mk1234",
          customerEmail: "merchant-test@prest.pos",
          metadata: { source: "diagnostic_test_ping", isDiagnostic: true },
        })
      ).toBe(true);

      expect(
        isDiagnosticPaymentRecord({
          providerPaymentId: "pay_real_123",
          customerEmail: "merchant-test@prest.pos",
        })
      ).toBe(true);

      expect(
        isDiagnosticPaymentRecord({
          providerPaymentId: "pay_real_123",
          customerEmail: "customer@example.com",
          transactionType: "customer_payment",
          reconciliationStatus: "linked",
        })
      ).toBe(false);
    });
  });

  describe("2. Authoritative Payment Method Normalization", () => {
    it("maps Razorpay Netbanking as netbanking (never upi)", () => {
      const res = normalizeProviderPaymentMethod("razorpay", {
        id: "pay_nb_1",
        method: "netbanking",
        bank: "HDFC",
        amount: 12000,
        currency: "INR",
      });
      expect(res.paymentMethod).toBe("netbanking");
      expect(res.providerMethodDetails?.bank).toBe("HDFC");
    });

    it("maps Razorpay UPI, Card, Wallet, EMI accurately and never defaults missing to upi", () => {
      expect(normalizeProviderPaymentMethod("razorpay", { method: "upi", vpa: "test@okaxis" }).paymentMethod).toBe("upi");
      expect(normalizeProviderPaymentMethod("razorpay", { method: "card", card: { network: "Visa", last4: "4242" } }).paymentMethod).toBe("card");
      expect(normalizeProviderPaymentMethod("razorpay", { method: "wallet", wallet: "paytm" }).paymentMethod).toBe("wallet");
      expect(normalizeProviderPaymentMethod("razorpay", { method: "emi" }).paymentMethod).toBe("emi");
      expect(normalizeProviderPaymentMethod("razorpay", {}).paymentMethod).toBe("unknown");
    });

    it("normalizes Stripe and PhonePe payment instruments accurately", () => {
      const stripeCard = normalizeProviderPaymentMethod("stripe", {
        latest_charge: {
          payment_method_details: {
            type: "card",
            card: { brand: "visa", last4: "4242" },
          },
        },
      });
      expect(stripeCard.paymentMethod).toBe("card");
      expect(stripeCard.providerMethodDetails?.card?.brand).toBe("visa");

      const phonepeUpi = normalizeProviderPaymentMethod("phonepe", {
        paymentInstrument: { type: "UPI_INTENT" },
      });
      expect(phonepeUpi.paymentMethod).toBe("upi");

      const phonepeNb = normalizeProviderPaymentMethod("phonepe", {
        paymentInstrument: { type: "NET_BANKING" },
      });
      expect(phonepeNb.paymentMethod).toBe("netbanking");
    });
  });

  describe("3. Multi-Currency Resolution & Gateway Capability Validation", () => {
    it("resolves INR for India, AED for UAE, USD for US", () => {
      expect(resolveOrganizationCurrency({ country: "IN" }).code).toBe("INR");
      expect(resolveOrganizationCurrency({ country: "AE" }).code).toBe("AED");
      expect(resolveOrganizationCurrency({ country: "US" }).code).toBe("USD");
      expect(resolveOrganizationCurrency({ country: "AE", defaultCurrency: "AED" }).code).toBe("AED");
    });

    it("enforces PhonePe INR-only restriction and rejects AED", () => {
      expect(validateGatewayCurrencySupport("phonepe", "INR").supported).toBe(true);
      const aedCheck = validateGatewayCurrencySupport("phonepe", "AED");
      expect(aedCheck.supported).toBe(false);
      expect(aedCheck.reason).toContain("INR");
    });

    it("supports AED and USD on Stripe and Razorpay (when international enabled)", () => {
      expect(validateGatewayCurrencySupport("stripe", "AED").supported).toBe(true);
      expect(validateGatewayCurrencySupport("stripe", "USD").supported).toBe(true);
      expect(validateGatewayCurrencySupport("razorpay", "AED", { internationalEnabled: true }).supported).toBe(true);
      expect(validateGatewayCurrencySupport("razorpay", "AED", { internationalEnabled: false }).supported).toBe(false);
    });

    it("handles 0-decimal (JPY), 2-decimal (INR/AED), and 3-decimal (BHD) minor units accurately", () => {
      expect(toMinorUnits(18.5, "INR")).toBe(1850);
      expect(fromMinorUnits(1850, "INR")).toBe(18.5);
      expect(toMinorUnits(500, "JPY")).toBe(500);
      expect(fromMinorUnits(500, "JPY")).toBe(500);
      expect(toMinorUnits(1.5, "BHD")).toBe(1500);
      expect(fromMinorUnits(1500, "BHD")).toBe(1.5);
      expect(formatCurrencyMinor(12000, "INR")).toContain("120.00");
      expect(formatCurrencyMinor(4400, "AED")).toContain("44.00");
    });
  });
});
