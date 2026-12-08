import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import crypto from "crypto";
import { PhonePeProviderAdapter } from "@/app/lib/payments/adapters/PhonePeProviderAdapter";

// In-Memory Database Simulator mimicking Convex tables
interface WebhookEventRecord {
  _id: string;
  organizationId: string;
  connectionId?: string;
  provider: string;
  providerEventId: string;
  eventType: string;
  eventCategory?: string;
  payload: string;
  signatureVerified: boolean;
  processingStatus: "received" | "verified" | "processing" | "processed" | "failed" | "ignored";
  attemptCount: number;
  receivedAt: number;
  processedAt?: number;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
}

interface PaymentTxnRecord {
  _id: string;
  organizationId: string;
  connectionId?: string;
  provider: string;
  providerPaymentId: string;
  providerOrderId?: string;
  internalOrderId?: string;
  amountMinor: number;
  currency: string;
  status: "authorized" | "captured" | "failed" | "pending" | "refunded" | "partially_refunded";
  providerStatus: string;
  paidAt?: number;
  failedAt?: number;
  createdAt: number;
  updatedAt: number;
}

let webhookEvents: WebhookEventRecord[] = [];
let transactions: PaymentTxnRecord[] = [];

const testMid = "M22019948210";
const testSecret = "099eb0cd-02cf-4e2a-8aca-3e6c6aff0399";
const testSaltIndex = "1";

function handleMockProcessWebhookEvent(args: any) {
  const now = Date.now();

  // 1. Deduplication check via provider and providerEventId
  const existing = webhookEvents.find(
    (e) => e.provider === args.provider && e.providerEventId === args.providerEventId
  );

  if (existing) {
    if (existing.processingStatus === "processed") {
      return {
        eventId: existing._id,
        alreadyProcessed: true,
        status: "processed",
      };
    }
    if (existing.processingStatus === "processing" && now - existing.updatedAt < 30000) {
      return {
        eventId: existing._id,
        alreadyProcessed: true,
        status: "processing",
      };
    }
  }

  // 2. Upsert webhook event
  let eventId = existing?._id;
  if (!existing) {
    eventId = `evt_rec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    webhookEvents.push({
      _id: eventId,
      organizationId: args.organizationId,
      connectionId: args.connectionId,
      provider: args.provider,
      providerEventId: args.providerEventId,
      eventType: args.eventType,
      payload: args.payload,
      signatureVerified: args.signatureVerified,
      processingStatus: args.signatureVerified ? "processing" : "failed",
      attemptCount: 1,
      receivedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  } else {
    existing.signatureVerified = args.signatureVerified;
    existing.processingStatus = args.signatureVerified ? "processing" : "failed";
    existing.attemptCount = (existing.attemptCount || 1) + 1;
    existing.updatedAt = now;
  }

  if (!args.signatureVerified) {
    return {
      eventId,
      success: false,
      error: "Signature verification failed. Unverified events are not processed.",
    };
  }

  // Parse payload
  let parsed: any = {};
  try {
    parsed = JSON.parse(args.payload);
    if (typeof parsed.response === "string") {
      const decoded = Buffer.from(parsed.response, "base64").toString("utf8");
      parsed = JSON.parse(decoded);
    }
  } catch {
    parsed = {};
  }

  // Simulated failure flag for test case 7
  if (parsed.simulateFailure) {
    const rec = webhookEvents.find((e) => e._id === eventId);
    if (rec) {
      rec.processingStatus = "failed";
      rec.lastError = "SIMULATED_TRANSIENT_ERROR: Database deadlock";
    }
    return {
      eventId,
      success: false,
      error: "SIMULATED_TRANSIENT_ERROR",
    };
  }

  const dataObj = parsed.data || parsed;
  const providerPaymentId =
    dataObj.transactionId ||
    dataObj.merchantTransactionId ||
    args.providerEventId;

  const rawCode = (parsed.code || dataObj.responseCode || args.eventType || "").toUpperCase();
  const rawState = (dataObj.state || "").toUpperCase();

  let normalizedStatus: "authorized" | "captured" | "failed" | "pending" = "pending";
  if (rawCode === "PAYMENT_SUCCESS" || rawCode === "SUCCESS" || rawState === "COMPLETED") {
    normalizedStatus = "captured";
  } else if (rawCode === "PAYMENT_ERROR" || rawState === "FAILED") {
    normalizedStatus = "failed";
  }

  // Ingest or update transaction ledger
  const existingTxn = transactions.find(
    (t) => t.provider === args.provider && t.providerPaymentId === providerPaymentId
  );

  if (existingTxn) {
    existingTxn.status = normalizedStatus;
    existingTxn.providerStatus = rawState || rawCode;
    existingTxn.updatedAt = now;
    if (normalizedStatus === "captured") existingTxn.paidAt = now;
  } else {
    transactions.push({
      _id: `txn_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      organizationId: args.organizationId,
      connectionId: args.connectionId,
      provider: args.provider,
      providerPaymentId,
      providerOrderId: dataObj.merchantTransactionId || providerPaymentId,
      amountMinor: dataObj.amount || 1000,
      currency: "INR",
      status: normalizedStatus,
      providerStatus: rawState || rawCode || normalizedStatus,
      paidAt: normalizedStatus === "captured" ? now : undefined,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Mark processed
  const rec = webhookEvents.find((e) => e._id === eventId);
  if (rec) {
    rec.processingStatus = "processed";
    rec.processedAt = now;
    rec.updatedAt = now;
  }

  return {
    eventId,
    success: true,
    status: "processed",
    alreadyProcessed: false,
  };
}

const mockStoreAdmin = {
  userId: "admin_user_phonepe",
  storeId: "store_phonepe_1",
  orgId: "org_phonepe_1" as any,
  storeSlug: "bistrot-del-aina",
  role: "org:admin",
  storeCountry: "IN",
  defaultCurrency: "INR",
  defaultCurrencySymbol: "₹",
  storeConvexClient: {
    query: vi.fn(async () => ({
      connectionId: "conn_phonepe_1",
      provider: "phonepe",
      status: "connected",
      providerAccountId: testMid,
      encryptedCredentials: {
        ciphertext: "mock_enc",
        iv: "mock_iv",
        authTag: "mock_tag",
      },
      metadata: {
        clientVersion: testSaltIndex,
        saltIndex: testSaltIndex,
      },
    })),
    mutation: vi.fn(async (_fn: any, args: any) => handleMockProcessWebhookEvent(args)),
  } as any,
};

vi.mock("@/app/lib/payments/authHelper", () => ({
  requireStoreAdminContext: vi.fn(async () => mockStoreAdmin),
  getStoreAdminContext: vi.fn(async () => mockStoreAdmin),
}));

vi.mock("@/convex/paymentGatewayCrypto", () => ({
  decryptCredentials: vi.fn(async () => ({
    keyId: testMid,
    keySecret: testSecret,
    clientSecret: testSecret,
    saltIndex: testSaltIndex,
  })),
}));

vi.mock("convex/browser", () => ({
  ConvexHttpClient: class {
    query = vi.fn(async () => ({
      connectionId: "conn_phonepe_1",
      organizationId: "org_phonepe_1",
      provider: "phonepe",
      status: "connected",
      providerAccountId: testMid,
      encryptedCredentials: { ciphertext: "abc", iv: "def", authTag: "ghi" },
      metadata: { clientVersion: testSaltIndex, saltIndex: testSaltIndex },
    }));
    mutation = vi.fn(async (_fn: any, args: any) => handleMockProcessWebhookEvent(args));
    setAuth = vi.fn();
  },
}));

import { POST as webhookHandler } from "./webhook/route";
import { POST as diagnosticHandler } from "./webhook/test/route";

describe("PhonePe Webhook Idempotency & Duplicate Event Suite", () => {
  const adapter = new PhonePeProviderAdapter();

  beforeEach(() => {
    webhookEvents = [];
    transactions = [];
    vi.clearAllMocks();
  });

  function createSignedPhonePeRequest(payloadObj: any, customXVerify?: string, headers: Record<string, string> = {}) {
    const jsonStr = JSON.stringify(payloadObj);
    const base64Response = Buffer.from(jsonStr).toString("base64");
    const bodyStr = JSON.stringify({ response: base64Response });

    const xVerify =
      customXVerify !== undefined
        ? customXVerify
        : adapter.generateXVerify(base64Response, "", testSecret, testSaltIndex);

    return new NextRequest("http://localhost:3000/api/payments/phonepe/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-verify": xVerify,
        ...headers,
      },
      body: bodyStr,
    });
  }

  // 1. First webhook delivery: event gets processed successfully
  it("1. First webhook delivery: event gets processed successfully into payment ledger", async () => {
    const payload = {
      success: true,
      code: "PAYMENT_SUCCESS",
      data: {
        merchantId: testMid,
        merchantTransactionId: "TXN_PHONEPE_101",
        transactionId: "T241024101",
        amount: 249900,
        state: "COMPLETED",
        responseCode: "SUCCESS",
      },
    };

    const req = createSignedPhonePeRequest(payload);
    const res = await webhookHandler(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.alreadyProcessed).toBe(false);
    expect(body.status).toBe("processed");

    // Verify ledger
    expect(transactions).toHaveLength(1);
    expect(transactions[0].providerPaymentId).toBe("T241024101");
    expect(transactions[0].status).toBe("captured");
    expect(transactions[0].amountMinor).toBe(249900);

    // Verify webhook event log
    expect(webhookEvents).toHaveLength(1);
    expect(webhookEvents[0].processingStatus).toBe("processed");
  });

  // 2. Second identical delivery: recognized as duplicate and acknowledged without processing again
  it("2. Second identical delivery: recognized as duplicate and acknowledged without processing again", async () => {
    const payload = {
      success: true,
      code: "PAYMENT_SUCCESS",
      data: {
        merchantId: testMid,
        merchantTransactionId: "TXN_PHONEPE_102",
        transactionId: "T241024102",
        amount: 150000,
        state: "COMPLETED",
        responseCode: "SUCCESS",
      },
    };

    // First delivery
    const req1 = createSignedPhonePeRequest(payload);
    const res1 = await webhookHandler(req1);
    const body1 = await res1.json();
    expect(res1.status).toBe(200);
    expect(body1.alreadyProcessed).toBe(false);

    // Second identical delivery
    const req2 = createSignedPhonePeRequest(payload);
    const res2 = await webhookHandler(req2);
    const body2 = await res2.json();

    expect(res2.status).toBe(200);
    expect(body2.success).toBe(true);
    expect(body2.alreadyProcessed).toBe(true);
    expect(body2.status).toBe("processed");
  });

  // 3. Same event delivered multiple times: only one ledger update
  it("3. Same event delivered multiple times: only one ledger record created", async () => {
    const payload = {
      success: true,
      code: "PAYMENT_SUCCESS",
      data: {
        merchantId: testMid,
        merchantTransactionId: "TXN_PHONEPE_103",
        transactionId: "T241024103",
        amount: 89000,
        state: "COMPLETED",
        responseCode: "SUCCESS",
      },
    };

    // 5 consecutive identical webhook deliveries
    for (let i = 0; i < 5; i++) {
      const req = createSignedPhonePeRequest(payload);
      const res = await webhookHandler(req);
      const data = await res.json();
      expect(res.status).toBe(200);
      if (i === 0) {
        expect(data.alreadyProcessed).toBe(false);
      } else {
        expect(data.alreadyProcessed).toBe(true);
      }
    }

    // Ledger must have strictly ONE record
    const matchingTxns = transactions.filter((t) => t.providerPaymentId === "T241024103");
    expect(matchingTxns).toHaveLength(1);
    expect(matchingTxns[0].amountMinor).toBe(89000);
  });

  // 4. Two simultaneous deliveries of the same event: only one successful processing
  it("4. Two simultaneous deliveries of the same event: handled safely without double entry", async () => {
    const payload = {
      success: true,
      code: "PAYMENT_SUCCESS",
      data: {
        merchantId: testMid,
        merchantTransactionId: "TXN_PHONEPE_104",
        transactionId: "T241024104",
        amount: 512000,
        state: "COMPLETED",
        responseCode: "SUCCESS",
      },
    };

    const reqA = createSignedPhonePeRequest(payload);
    const reqB = createSignedPhonePeRequest(payload);

    // Run simultaneously via Promise.all
    const [resA, resB] = await Promise.all([webhookHandler(reqA), webhookHandler(reqB)]);
    const [dataA, dataB] = await Promise.all([resA.json(), resB.json()]);

    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);

    // One of them is processed fresh, the other is flagged as alreadyProcessed
    const alreadyProcessedFlags = [dataA.alreadyProcessed, dataB.alreadyProcessed];
    expect(alreadyProcessedFlags).toContain(false);
    expect(alreadyProcessedFlags).toContain(true);

    // Ledger has exactly 1 entry
    const matchingTxns = transactions.filter((t) => t.providerPaymentId === "T241024104");
    expect(matchingTxns).toHaveLength(1);
  });

  // 5. Different events for the same transaction: legitimate status updates are not incorrectly discarded
  it("5. Different events for the same transaction: legitimate status updates are not discarded", async () => {
    const txnId = "TXN_PHONEPE_105";

    // Event 1: Initial PAYMENT_PENDING callback
    const pendingPayload = {
      success: true,
      code: "PAYMENT_PENDING",
      data: {
        merchantId: testMid,
        merchantTransactionId: txnId,
        transactionId: "T241024105",
        amount: 320000,
        state: "PENDING",
        responseCode: "PENDING",
      },
    };

    const req1 = createSignedPhonePeRequest(pendingPayload);
    const res1 = await webhookHandler(req1);
    const data1 = await res1.json();

    expect(res1.status).toBe(200);
    expect(data1.alreadyProcessed).toBe(false);
    expect(transactions[0].status).toBe("pending");

    // Event 2: Later PAYMENT_SUCCESS callback for the SAME transaction
    const successPayload = {
      success: true,
      code: "PAYMENT_SUCCESS",
      data: {
        merchantId: testMid,
        merchantTransactionId: txnId,
        transactionId: "T241024105",
        amount: 320000,
        state: "COMPLETED",
        responseCode: "SUCCESS",
      },
    };

    const req2 = createSignedPhonePeRequest(successPayload);
    const res2 = await webhookHandler(req2);
    const data2 = await res2.json();

    expect(res2.status).toBe(200);
    expect(data2.success).toBe(true);
    // Legitimate state update is NOT flagged as duplicate because event/state is distinct
    expect(data2.alreadyProcessed).toBe(false);

    // Transaction is legitimately transitioned to captured
    expect(transactions).toHaveLength(1);
    expect(transactions[0].status).toBe("captured");
  });

  // 6. Invalid signature: rejected without processing
  it("6. Invalid signature: rejected with HTTP 400 without ledger modification", async () => {
    const payload = {
      success: true,
      code: "PAYMENT_SUCCESS",
      data: {
        merchantId: testMid,
        merchantTransactionId: "TXN_PHONEPE_FORGED",
        transactionId: "T_FORGED",
        amount: 999900,
        state: "COMPLETED",
      },
    };

    // Invalid tampered signature
    const req = createSignedPhonePeRequest(payload, "invalid_sha256_hash###1");
    const res = await webhookHandler(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.success).toBe(false);
    expect(data.error).toContain("Invalid X-VERIFY");

    // Transaction ledger must NOT have been updated
    const forgedTxn = transactions.find((t) => t.providerPaymentId === "T_FORGED");
    expect(forgedTxn).toBeUndefined();
  });

  // 7. Failed initial processing: retry works correctly
  it("7. Failed initial processing: retry works correctly and completes processing", async () => {
    const payload: {
      success: boolean;
      code: string;
      simulateFailure?: boolean;
      data: Record<string, any>;
    } = {
      success: true,
      code: "PAYMENT_SUCCESS",
      simulateFailure: true,
      data: {
        merchantId: testMid,
        merchantTransactionId: "TXN_PHONEPE_RETRY",
        transactionId: "T241024107",
        amount: 75000,
        state: "COMPLETED",
      },
    };

    // First attempt fails
    const req1 = createSignedPhonePeRequest(payload);
    const res1 = await webhookHandler(req1);
    const data1 = await res1.json();

    // Verify it failed
    expect(webhookEvents[0].processingStatus).toBe("failed");

    // Second attempt: transient issue resolved (simulateFailure removed)
    delete payload.simulateFailure;
    const req2 = createSignedPhonePeRequest(payload);
    const res2 = await webhookHandler(req2);
    const data2 = await res2.json();

    expect(res2.status).toBe(200);
    expect(data2.success).toBe(true);
    expect(data2.status).toBe("processed");
    expect(data2.alreadyProcessed).toBe(false); // retry completed the processing

    // Ledger has the captured transaction
    const txn = transactions.find((t) => t.providerPaymentId === "T241024107");
    expect(txn).toBeDefined();
    expect(txn?.status).toBe("captured");
  });

  // 8. Full Diagnostic Integration Endpoint Verification
  it("8. Runs full PhonePe diagnostic health checks route: All 4 checks pass", async () => {
    const req = new NextRequest("http://localhost:3000/api/payments/phonepe/webhook/test", {
      method: "POST",
    });

    const res = await diagnosticHandler(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.allPassed).toBe(true);

    expect(data.checks.endpointReachability.status).toBe("passed");
    expect(data.checks.signatureVerification.status).toBe("passed");
    expect(data.checks.callbackProcessing.status).toBe("passed");
    expect(data.checks.idempotencyHandling.status).toBe("passed");
    expect(data.checks.idempotencyHandling.message).toContain("Duplicate callback event safely recognized");
  });
});
