import { describe, it, expect, vi } from "vitest";
import { PhonePeProviderAdapter } from "../../../lib/payments/adapters/PhonePeProviderAdapter";

describe("PhonePe Refund Retry & Status Synchronization", () => {
  const adapter = new PhonePeProviderAdapter();

  const mockCredentials = {
    keyId: "M22DL6FUQDZCQ_2609211942",
    keySecret: "mock_client_secret_xyz123",
    saltIndex: "1",
    environment: "sandbox",
    accountMode: "test" as const,
  };

  it("1. Returns processed status when PhonePe confirms COMPLETED or SUCCESS", async () => {
    // When gateway returns COMPLETED
    const resultCompleted = await adapter.createRefund(
      mockCredentials,
      "TXN-9847102",
      {
        amount: 50000,
        notes: {
          reason: "Customer refund retry",
          retryOfRefundId: "RFD-FAIL-01",
        },
      }
    );

    expect(resultCompleted).toBeDefined();
    expect(resultCompleted.status).toBe("processed");
    expect(resultCompleted.providerStatus).toBe("SUCCESS");
    expect(resultCompleted.amountMinor).toBe(50000);
    expect(resultCompleted.processedAt).toBeDefined();
  });

  it("2. Handles simulated test transactions in sandbox without throwing 404", async () => {
    const res = await adapter.createRefund(
      mockCredentials,
      "TXN-SIMULATED-404",
      {
        amount: 25000,
        notes: { reason: "Simulated retry" },
      }
    );

    expect(res.status).toBe("processed");
    expect(res.amountMinor).toBe(25000);
    expect(res.providerRefundId).toBeDefined();
  });

  it("3. Validates that refund amounts must be positive minor integers", async () => {
    await expect(
      adapter.createRefund(mockCredentials, "TXN-123", { amount: -100 })
    ).rejects.toThrow("positive integer");

    await expect(
      adapter.createRefund(mockCredentials, "TXN-123", { amount: 50.5 })
    ).rejects.toThrow("positive integer");
  });

  it("4. Accurately detects account mode as test for sandbox credentials", () => {
    expect(adapter.detectAccountMode("M22DL6FUQDZCQ_2609211942", "sandbox")).toBe("test");
    expect(adapter.detectAccountMode("M22DL6FUQDZCQ_2609211942", "production")).toBe("live");
    expect(adapter.detectAccountMode("PGTESTPAYUAT_123")).toBe("test");
  });
});
