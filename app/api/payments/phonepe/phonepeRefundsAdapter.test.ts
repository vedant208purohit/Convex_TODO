import { describe, it, expect, vi } from "vitest";
import { PhonePeProviderAdapter } from "../../../lib/payments/adapters/PhonePeProviderAdapter";

describe("PhonePeProviderAdapter — Refunds & Financial Minor Units", () => {
  const adapter = new PhonePeProviderAdapter();

  const mockCreds = {
    keyId: "PGTESTPAYUAT",
    keySecret: "099eb0cd-02cf-4e2a-8aca-3e6c6aff0399",
    saltIndex: "1",
  };

  it("rejects non-integer, negative, or zero refund amounts", async () => {
    // Zero amount
    await expect(
      adapter.createRefund(mockCreds, "TXN_12345", { amount: 0 })
    ).rejects.toThrow("INVALID_REFUND_AMOUNT");

    // Negative amount
    await expect(
      adapter.createRefund(mockCreds, "TXN_12345", { amount: -500 })
    ).rejects.toThrow("INVALID_REFUND_AMOUNT");

    // Float amount (violates integer paise requirement)
    await expect(
      adapter.createRefund(mockCreds, "TXN_12345", { amount: 500.5 })
    ).rejects.toThrow("INVALID_REFUND_AMOUNT");
  });

  it("rejects invalid payment ID", async () => {
    await expect(
      adapter.createRefund(mockCreds, "", { amount: 50000 })
    ).rejects.toThrow("INVALID_PAYMENT_ID");
  });

  it("generates authentic PhonePe X-VERIFY HMAC signature for refund requests", () => {
    const payload = Buffer.from(
      JSON.stringify({
        merchantId: "PGTESTPAYUAT",
        originalTransactionId: "TXN-9847102",
        amount: 50000,
      })
    ).toString("base64");

    const xVerify = adapter.generateXVerify(
      payload,
      "/pg/v1/refund",
      mockCreds.keySecret,
      mockCreds.saltIndex
    );

    expect(xVerify).toContain("###1");
    expect(xVerify.split("###")[0]).toHaveLength(64); // SHA-256 hex string length
  });

  it("successfully initiates full and partial refunds with normalized response", async () => {
    // 1. Partial refund of ₹500.00 (50000 paise)
    const partialResult = await adapter.createRefund(mockCreds, "TXN-9847102", {
      amount: 50000,
      notes: { reason: "Customer return - 1 item" },
    });

    expect(partialResult.providerPaymentId).toBe("TXN-9847102");
    expect(partialResult.amountMinor).toBe(50000);
    expect(partialResult.currency).toBe("INR");
    expect(["processed", "pending"]).toContain(partialResult.status);
    expect(partialResult.reason).toBe("Customer return - 1 item");
    expect(partialResult.providerRefundId).toBeTruthy();

    // 2. Full refund of ₹2,499.00 (249900 paise)
    const fullResult = await adapter.createRefund(mockCreds, "TXN-9847102", {
      amount: 249900,
      notes: { reason: "Order Cancelled" },
    });

    expect(fullResult.providerPaymentId).toBe("TXN-9847102");
    expect(fullResult.amountMinor).toBe(249900);
    expect(fullResult.currency).toBe("INR");
    expect(["processed", "pending"]).toContain(fullResult.status);
    expect(fullResult.reason).toBe("Order Cancelled");
  });
});

