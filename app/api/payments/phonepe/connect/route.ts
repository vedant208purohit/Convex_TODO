import { NextRequest, NextResponse } from "next/server";
import { getPaymentAdapter } from "../../../../lib/payments/registry";
import { requireStoreAdminContext } from "../../../../lib/payments/authHelper";
import { api } from "../../../../../convex/_generated/api";

export const dynamic = "force-dynamic";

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

    const merchantId = String(
      body?.merchantId || body?.merchant_id || body?.keyId || body?.key_id || ""
    )
      .trim()
      .replace(/^['"]|['"]$/g, "");

    const saltKey = String(
      body?.saltKey || body?.salt_key || body?.keySecret || body?.key_secret || ""
    )
      .trim()
      .replace(/^['"]|['"]$/g, "");

    const saltIndex = String(body?.saltIndex || body?.salt_index || "1").trim() || "1";
    const requestedEnv = String(body?.environment || "").trim().toLowerCase();

    if (!merchantId) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_CREDENTIALS",
          error: "Merchant ID (MID) is required.",
        },
        { status: 400 }
      );
    }

    if (!saltKey) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_CREDENTIALS",
          error: "Salt Key (API Key) is required.",
        },
        { status: 400 }
      );
    }

    const adapter = getPaymentAdapter("phonepe");

    // 3. Syntactic Validation
    const formatCheck = adapter.validateKeyFormat(merchantId, saltKey);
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
      keyId: merchantId,
      keySecret: saltKey,
      saltIndex,
    });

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

    // 5. Fetch Profile
    const profileResult = await adapter.fetchProfile({
      keyId: merchantId,
      keySecret: saltKey,
    });

    const accountMode =
      requestedEnv === "sandbox" || requestedEnv === "test"
        ? "test"
        : verifyResult.accountMode || "live";

    const merchantName =
      profileResult.merchant_name || verifyResult.merchantName || `PhonePe (${merchantId})`;

    // 6. Encrypt & Save to Polymorphic payment_gateway_connections Table
    const connectionId = await storeContext.storeConvexClient.mutation(
      api.paymentGateways.saveConnection,
      {
        organizationId: storeContext.orgId,
        provider: "phonepe",
        connectionType: "api_key",
        providerAccountId: merchantId,
        merchantName,
        accountMode,
        status: "connected",
        rawCredentials: {
          keyId: merchantId,
          keySecret: saltKey,
          webhookSecret: `wh_${merchantId}_${saltIndex}`,
        },
        isDefault: false,
        metadata: {
          saltIndex,
          callbackUrl: "https://api.sbscommerce.io/v1/gateways/phonepe/webhook",
          connectedVia: "api_keys",
          webhookConfigured: true,
          connectedAt: Date.now(),
        },
      }
    );

    const now = new Date().toISOString();

    // 7. Safe Public Response (never returns the salt key or secrets)
    return NextResponse.json({
      success: true,
      provider: "phonepe",
      status: "connected",
      connectionType: "api_key",
      accountMode,
      merchantName,
      merchantId,
      saltIndex,
      connectedAt: now,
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

