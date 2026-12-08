import { NextRequest, NextResponse } from "next/server";
import { getPaymentAdapter } from "../../../../lib/payments/registry";
import { requireStoreAdminContext } from "../../../../lib/payments/authHelper";
import { api } from "../../../../../convex/_generated/api";

export const dynamic = "force-dynamic";

/**
 * PhonePe PG Onboarding Step 2: API Credentials Submission
 *
 * Validates merchant credentials and securely persists them in the isolated
 * store database vault with status "pending" (not marked as connected until Step 3).
 * Never exposes secrets in logs or responses.
 */
export async function POST(req: NextRequest) {
  try {
    // 1. Authenticate Caller & Resolve Store Context
    let storeContext: any;
    try {
      storeContext = await requireStoreAdminContext(req);
    } catch (authErr: any) {
      return NextResponse.json(
        {
          success: false,
          code: authErr.code || "UNAUTHORIZED",
          error: authErr.message || "Unauthorized access.",
        },
        { status: authErr.status || 401 }
      );
    }

    // 2. Parse & Validate Body
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          code: "BAD_REQUEST",
          error: "Invalid JSON request body.",
        },
        { status: 400 }
      );
    }

    const clientId = String(
      body?.clientId || body?.client_id || body?.merchantId || body?.merchant_id || body?.keyId || ""
    )
      .trim()
      .replace(/^['"]|['"]$/g, "");

    const clientSecret = String(
      body?.clientSecret || body?.client_secret || body?.saltKey || body?.salt_key || body?.keySecret || ""
    )
      .trim()
      .replace(/^['"]|['"]$/g, "");

    const clientVersion = String(
      body?.clientVersion || body?.client_version || body?.saltIndex || body?.salt_index || "1"
    ).trim() || "1";

    const environment = (body?.environment === "sandbox" || body?.environment === "test")
      ? "sandbox"
      : "production";

    if (!clientId) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_CREDENTIALS",
          error: "Client ID is required.",
        },
        { status: 400 }
      );
    }

    if (!clientSecret) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_CREDENTIALS",
          error: "Client Secret is required.",
        },
        { status: 400 }
      );
    }

    const adapter = getPaymentAdapter("phonepe");

    // 3. Syntactic Validation
    const formatCheck = (adapter as any).validateCredentialsFormat
      ? (adapter as any).validateCredentialsFormat(clientId, clientSecret, clientVersion)
      : adapter.validateKeyFormat(clientId, clientSecret);

    if (!formatCheck.valid) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_CREDENTIALS",
          error: formatCheck.error,
        },
        { status: 400 }
      );
    }

    // 4. Verify Credentials with PhonePe Adapter
    const verifyResult = await adapter.verifyCredentials({
      keyId: clientId,
      keySecret: clientSecret,
      saltIndex: clientVersion,
      clientId,
      clientSecret,
      clientVersion,
      environment,
    } as any);

    if (!verifyResult.verified) {
      const normalized = adapter.normalizeError({
        code: verifyResult.code,
        message: verifyResult.message,
      });

      return NextResponse.json(
        {
          success: false,
          code: normalized.code,
          error: verifyResult.message,
        },
        { status: normalized.httpStatus || 400 }
      );
    }

    const accountMode = verifyResult.accountMode || (environment === "sandbox" ? "test" : "live");
    const host =
      req.headers.get("x-forwarded-host") ||
      req.headers.get("host") ||
      "proper-butterfly-725.convex.cloud";
    const proto =
      req.headers.get("x-forwarded-proto") ||
      (host.includes("localhost") ? "http" : "https");
    const callbackUrl = `${proto}://${host}/api/payments/phonepe/webhook?store=${storeContext.slug || "default"}`;

    // 5. Encrypt & Save to Polymorphic payment_gateway_connections Table as "pending"
    // Per requirement: DO NOT mark PhonePe as Connected at this stage.
    const connectionId = await storeContext.storeConvexClient.mutation(
      api.paymentGateways.saveConnection,
      {
        organizationId: storeContext.orgId,
        provider: "phonepe",
        connectionType: "api_key",
        providerAccountId: clientId,
        merchantName: verifyResult.merchantName || `PhonePe (${clientId})`,
        accountMode,
        status: "pending", // Pending until Phase 3 Webhook & Test verification
        rawCredentials: {
          keyId: clientId,
          keySecret: clientSecret,
          webhookSecret: `wh_${clientId}_${clientVersion}`,
        },
        isDefault: false,
        metadata: {
          clientId,
          clientVersion,
          environment,
          callbackUrl,
          onboardingPhase: 2,
          phase2CompletedAt: Date.now(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      phase: 2,
      status: "pending",
      clientId,
      clientVersion,
      environment,
      accountMode,
      callbackUrl,
      connectionId,
    });
  } catch (err: any) {
    const adapter = getPaymentAdapter("phonepe");
    const normalized = adapter.normalizeError(err);

    return NextResponse.json(
      {
        success: false,
        code: normalized.code,
        error: normalized.message,
      },
      { status: normalized.httpStatus || 500 }
    );
  }
}

