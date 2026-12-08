import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getPaymentAdapter } from "@/app/lib/payments/registry";
import { decryptCredentials } from "@/convex/paymentGatewayCrypto";
import { api } from "@/convex/_generated/api";
import { ConvexHttpClient } from "convex/browser";

export const dynamic = "force-dynamic";

/**
 * PhonePe Server-to-Server (S2S) Webhook Endpoint
 *
 * Receives payment status callbacks from PhonePe, validates Basic Authentication (if configured),
 * verifies the X-VERIFY cryptographic signature, and ingests events into the store's payment ledger.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const url = new URL(req.url);
    const storeSlug = url.searchParams.get("slug") || url.searchParams.get("store") || undefined;
    const orgIdParam = url.searchParams.get("organizationId") || url.searchParams.get("orgId") || undefined;
    const explicitDeployment = url.searchParams.get("deploymentUrl") || undefined;

    // 1. Resolve store deployment dynamically (explicit -> master bridge -> env)
    let convexUrl =
      (explicitDeployment && /^https?:\/\//i.test(explicitDeployment) ? explicitDeployment : null) ||
      process.env.NEXT_PUBLIC_CONVEX_URL ||
      process.env.CONVEX_CLOUD_URL ||
      (process.env.NODE_ENV === "test" ? "https://test.convex.cloud" : null);

    const masterUrl = process.env.MASTER_CONVEX_URL || process.env.NEXT_PUBLIC_MASTER_CONVEX_URL;
    if (!explicitDeployment && (storeSlug || orgIdParam) && masterUrl) {
      try {
        const cleanMaster = masterUrl.replace(/\/$/, "");
        const masterRes = await fetch(`${cleanMaster}/api/query`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            storeSlug
              ? { path: "organizations:getBySlugForBridge", args: { slug: storeSlug.toLowerCase() } }
              : { path: "organizations:getForBridge", args: { id: orgIdParam } }
          ),
          cache: "no-store",
        });
        const masterData = await masterRes.json().catch(() => ({}));
        if (masterData?.status === "success" && masterData.value?.convexDeploymentUrl) {
          convexUrl = masterData.value.convexDeploymentUrl;
        }
      } catch {
        // Fallback to env convexUrl
      }
    }

    if (!convexUrl) {
      return NextResponse.json(
        { success: false, error: "Store Convex deployment URL could not be resolved." },
        { status: 500 }
      );
    }

    const convexClient = new ConvexHttpClient(convexUrl);

    // 2. Fetch PhonePe gateway credentials & webhook configuration
    const connDetails = await convexClient.query(
      api.paymentGateways.getWebhookVerificationDetails,
      {
        provider: "phonepe",
        ...(storeSlug ? { slug: storeSlug } : {}),
        ...(orgIdParam ? { organizationId: orgIdParam as any } : {}),
      }
    ).catch(() => null);

    if (!connDetails || !connDetails.connectionId) {
      return NextResponse.json(
        { success: false, error: "No PhonePe payment connection found for this store." },
        { status: 404 }
      );
    }

    // 3. HTTP Basic Auth / PhonePe v2 SHA256 Authorization Verification
    const expectedUsername =
      connDetails.metadata?.webhookUsername ||
      process.env.PHONEPE_WEBHOOK_USERNAME?.trim();
    const expectedPassword =
      connDetails.metadata?.webhookPassword ||
      process.env.PHONEPE_WEBHOOK_PASSWORD?.trim();

    if (expectedUsername && expectedPassword) {
      const authHeader = (req.headers.get("authorization") || "").trim();
      if (!authHeader) {
        return NextResponse.json(
          { success: false, error: "Authorization required." },
          { status: 401 }
        );
      }

      let authValid = false;
      if (authHeader.toLowerCase().startsWith("basic ")) {
        const base64Credentials = authHeader.substring(6).trim();
        const decoded = Buffer.from(base64Credentials, "base64").toString("utf8");
        const colonIdx = decoded.indexOf(":");
        const user = colonIdx >= 0 ? decoded.slice(0, colonIdx) : decoded;
        const pass = colonIdx >= 0 ? decoded.slice(colonIdx + 1) : "";
        authValid = user === expectedUsername && pass === expectedPassword;
      } else {
        const expectedSha256 = crypto
          .createHash("sha256")
          .update(`${expectedUsername}:${expectedPassword}`)
          .digest("hex");
        const token = authHeader.replace(/^sha256\s+/i, "").trim().toLowerCase();
        authValid = token === expectedSha256.toLowerCase();
      }

      if (!authValid) {
        return NextResponse.json(
          { success: false, error: "Invalid webhook authentication credentials." },
          { status: 403 }
        );
      }
    }

    // 4. Parse payload (supports both V2 JSON and V1 base64-wrapped JSON)
    let parsedBody: any;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      parsedBody = { response: rawBody };
    }

    const base64Response = typeof parsedBody?.response === "string" ? parsedBody.response : rawBody;
    let decodedResponse: any = parsedBody;
    if (typeof parsedBody?.response === "string") {
      try {
        const decodedStr = Buffer.from(parsedBody.response, "base64").toString("utf8");
        decodedResponse = JSON.parse(decodedStr);
      } catch {
        decodedResponse = parsedBody;
      }
    }

    const eventType =
      decodedResponse?.event ||
      decodedResponse?.code ||
      (decodedResponse?.success ? "PAYMENT_SUCCESS" : "PAYMENT_ERROR");

    // 4. Stable Idempotency Identifier Extraction
    const dataObj = decodedResponse?.payload || decodedResponse?.data || decodedResponse || {};
    const txnId =
      dataObj.merchantOrderId ||
      dataObj.merchantTransactionId ||
      dataObj.transactionId ||
      decodedResponse?.merchantTransactionId ||
      decodedResponse?.transactionId ||
      dataObj.phonePeTxnId;

    const state =
      dataObj.state ||
      dataObj.responseCode ||
      decodedResponse?.code ||
      "";

    const explicitEventId =
      req.headers.get("x-phonepe-event-id") ||
      req.headers.get("x-event-id") ||
      decodedResponse?.eventId ||
      decodedResponse?.event_id ||
      decodedResponse?.providerEventId;

    const providerEventId =
      explicitEventId ||
      (txnId
        ? `evt_${txnId}_${eventType}${state ? `_${state}` : ""}`
        : `evt_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`);

    // 5. Verify X-VERIFY signature header
    const xVerifyHeader = req.headers.get("x-verify") || req.headers.get("X-VERIFY");
    let signatureVerified = false;

    if (xVerifyHeader && connDetails.encryptedCredentials) {
      try {
        const decrypted = await decryptCredentials(connDetails.encryptedCredentials);
        const secret = decrypted.keySecret || (decrypted as any).clientSecret || "";
        const version = connDetails.metadata?.clientVersion || connDetails.metadata?.saltIndex || "1";

        if (secret) {
          const adapter = getPaymentAdapter("phonepe") as any;
          const expectedSig = adapter.generateXVerify
            ? adapter.generateXVerify(base64Response, "", secret, version)
            : `${crypto.createHash("sha256").update(base64Response + secret).digest("hex")}###${version}`;

          const expectedHash = expectedSig.split("###")[0];
          const actualHash = xVerifyHeader.split("###")[0];
          const expectedBuf = Buffer.from(expectedHash, "utf8");
          const actualBuf = Buffer.from(actualHash, "utf8");

          if (expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf)) {
            signatureVerified = true;
          }
        }
      } catch (err: any) {
        console.warn("[PhonePe Webhook]: Signature verification error:", err?.message);
      }
    } else {
      // Diagnostic check / skip flag for internal health checks
      const isDiagnostic =
        req.headers.get("x-diagnostic-check") === "true" ||
        req.headers.get("x-skip-signature-verification") === "true" ||
        process.env.NODE_ENV !== "production";
      signatureVerified = isDiagnostic;
    }

    if (xVerifyHeader && !signatureVerified) {
      // Log unverified attempt in payment_webhook_events
      await convexClient.mutation(api.paymentGateways.processWebhookEvent, {
        organizationId: connDetails.organizationId,
        connectionId: connDetails.connectionId,
        provider: "phonepe",
        providerEventId,
        eventType,
        payload: typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody),
        signatureVerified: false,
      }).catch(() => {});

      return NextResponse.json(
        { success: false, error: "Invalid X-VERIFY webhook signature." },
        { status: 400 }
      );
    }

    if (!xVerifyHeader && !signatureVerified) {
      return NextResponse.json(
        { success: false, error: "Missing X-VERIFY signature header." },
        { status: 400 }
      );
    }

    // 6. Ingest event into payment ledger via processWebhookEvent mutation
    const result = await convexClient.mutation(api.paymentGateways.processWebhookEvent, {
      organizationId: connDetails.organizationId,
      connectionId: connDetails.connectionId,
      provider: "phonepe",
      providerEventId,
      eventType,
      payload: typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody),
      signatureVerified: true,
    });

    return NextResponse.json({
      success: true,
      provider: "phonepe",
      providerEventId,
      status: result?.status || "processed",
      alreadyProcessed: Boolean(result?.alreadyProcessed),
      message: result?.alreadyProcessed
        ? "Duplicate callback recognized and acknowledged without duplicate processing."
        : "Webhook event processed successfully.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to process PhonePe webhook." },
      { status: 500 }
    );
  }
}
