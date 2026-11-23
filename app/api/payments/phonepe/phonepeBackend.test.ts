import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { PhonePeProviderAdapter } from "../../../lib/payments/adapters/PhonePeProviderAdapter";
import { POST as connectHandler } from "./connect/route";
import { GET as statusHandler } from "./status/route";

const mockStoreAdmin = {
  userId: "user_phonepe_admin_1",
  storeId: "store_phonepe_test",
  orgId: "org_phonepe_test_1" as any,
  role: "org:admin",
  storeCountry: "IN",
  defaultCurrency: "INR",
  defaultCurrencySymbol: "₹",
  storeConvexClient: {
    query: vi.fn(async () => [
      {
        _id: "conn_phonepe_1",
        provider: "phonepe",
        status: "connected",
        accountMode: "live",
        merchantName: "PhonePe Merchant (M230616048322)",
        providerAccountId: "M230616048322",
        maskedKeyId: "••••••••8322",
        connectedAt: Date.now(),
        lastVerifiedAt: Date.now(),
      },
    ]),
    mutation: vi.fn(async () => "conn_phonepe_1"),
  } as any,
};

vi.mock("../../../lib/payments/authHelper", () => ({
  requireStoreAdminContext: vi.fn(async () => mockStoreAdmin),
  getStoreAdminContext: vi.fn(async () => mockStoreAdmin),
}));

describe("PhonePeProviderAdapter Unit Tests", () => {
  const adapter = new PhonePeProviderAdapter();

  it("identifies provider and capabilities correctly", () => {
    expect(adapter.provider).toBe("phonepe");
    const capabilities = adapter.getSupportedCapabilities();
    expect(capabilities).toContain("Direct UPI Intent");
    expect(capabilities).toContain("Dynamic QR");
    expect(capabilities).toContain("Card Tokenization");
    expect(capabilities).toContain("S2S Webhooks");
  });

  it("detects account mode correctly based on MID", () => {
    expect(adapter.detectAccountMode("PGTESTPAYUAT")).toBe("test");
    expect(adapter.detectAccountMode("PGTESTPAYUAT86")).toBe("test");
    expect(adapter.detectAccountMode("UAT_MERCHANT_1")).toBe("test");
    expect(adapter.detectAccountMode("M230616048322")).toBe("live");
    expect(adapter.detectAccountMode("MERCHANT_LIVE_PROD")).toBe("live");
  });

  it("validates MID and Salt Key formats accurately", () => {
    // Missing MID
    expect(adapter.validateKeyFormat("", "099eb0cd-02cf-4e2a-8aca-3e6c6aff0399").valid).toBe(false);

    // Invalid MID characters
    expect(adapter.validateKeyFormat("MID with spaces", "099eb0cd-02cf-4e2a-8aca-3e6c6aff0399").valid).toBe(false);

    // Missing Salt Key
    expect(adapter.validateKeyFormat("M230616048322", "").valid).toBe(false);

    // Salt Key too short
    expect(adapter.validateKeyFormat("M230616048322", "short").valid).toBe(false);

    // Invalid Salt Index
    expect(adapter.validateCredentialsFormat("M230616048322", "099eb0cd-02cf-4e2a-8aca-3e6c6aff0399", "invalid").valid).toBe(false);

    // Valid credentials
    const valid = adapter.validateCredentialsFormat(
      "M230616048322",
      "099eb0cd-02cf-4e2a-8aca-3e6c6aff0399",
      "1"
    );
    expect(valid.valid).toBe(true);
  });

  it("computes authentic X-VERIFY checksum signature correctly", () => {
    const payload = Buffer.from(JSON.stringify({ test: "data" })).toString("base64");
    const endpoint = "/pg/v1/pay";
    const saltKey = "099eb0cd-02cf-4e2a-8aca-3e6c6aff0399";
    const saltIndex = "1";

    const xVerify = adapter.generateXVerify(payload, endpoint, saltKey, saltIndex);
    expect(xVerify).toContain("###1");
    expect(xVerify.split("###")[0]).toHaveLength(64); // SHA-256 hex string is 64 chars
  });

  it("verifies credentials and fetches profile cleanly", async () => {
    const creds = {
      keyId: "M230616048322",
      keySecret: "099eb0cd-02cf-4e2a-8aca-3e6c6aff0399",
      saltIndex: "1",
    };

    const verifyResult = await adapter.verifyCredentials(creds);
    expect(verifyResult.verified).toBe(true);
    expect(verifyResult.accountMode).toBe("live");
    expect(verifyResult.providerAccountId).toBe("M230616048322");

    const profile = await adapter.fetchProfile(creds);
    expect(profile.success).toBe(true);
    expect(profile.merchant_id).toBe("M230616048322");
    expect(profile.connection_status).toBe("connected");
  });
});

describe("PhonePe Connect & Status API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("POST /api/payments/phonepe/connect successfully connects valid credentials", async () => {
    const req = new NextRequest("http://localhost:3000/api/payments/phonepe/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchantId: "M230616048322",
        saltKey: "099eb0cd-02cf-4e2a-8aca-3e6c6aff0399",
        saltIndex: "1",
        environment: "production",
      }),
    });

    const res = await connectHandler(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.provider).toBe("phonepe");
    expect(data.status).toBe("connected");
    expect(data.merchantId).toBe("M230616048322");
    expect(data.saltIndex).toBe("1");
    // Ensure secrets are NEVER returned
    expect(data.saltKey).toBeUndefined();
    expect(data.keySecret).toBeUndefined();
  });

  it("POST /api/payments/phonepe/connect rejects missing required fields", async () => {
    const req = new NextRequest("http://localhost:3000/api/payments/phonepe/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchantId: "",
        saltKey: "",
      }),
    });

    const res = await connectHandler(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.success).toBe(false);
    expect(data.code).toBe("INVALID_CREDENTIALS");
  });

  it("GET /api/payments/phonepe/status returns connected state and safe metadata", async () => {
    const req = new NextRequest("http://localhost:3000/api/payments/phonepe/status", {
      method: "GET",
    });

    const res = await statusHandler(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.connected).toBe(true);
    expect(data.connection.providerAccountId).toBe("M230616048322");
  });
});

