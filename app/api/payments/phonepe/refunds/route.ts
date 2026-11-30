import { NextRequest, NextResponse } from "next/server";
import { getPaymentAdapter } from "../../../../lib/payments/registry";
import { requireStoreAdminContext } from "../../../../lib/payments/authHelper";
import { decryptCredentials } from "../../../../../convex/paymentGatewayCrypto";
import { api } from "../../../../../convex/_generated/api";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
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

    const { searchParams } = new URL(req.url);
    const page = Math.max(parseInt(searchParams.get("page") || "1", 10), 1);
    const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "10", 10), 1), 100);
    const status = searchParams.get("status") || undefined;
    const providerPaymentId = searchParams.get("payment_id") || undefined;
    const search = searchParams.get("search") || undefined;
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");

    const from = fromParam ? parseInt(fromParam, 10) : undefined;
    const to = toParam ? parseInt(toParam, 10) : undefined;

    const connection = await storeContext.storeConvexClient.query(
      api.paymentGateways.getConnectionCredentials,
      {
        organizationId: storeContext.orgId,
        provider: "phonepe",
      }
    );

    if (!connection) {
      return NextResponse.json(
        {
          success: false,
          code: "CONNECTION_NOT_FOUND",
          error: "No PhonePe connection found for this store. Please connect PhonePe in Marketplace.",
        },
        { status: 404 }
      );
    }

    if (connection.status !== "connected") {
      return NextResponse.json(
        {
          success: false,
          code: "CONNECTION_NOT_ACTIVE",
          error: `PhonePe connection is not active (current status: "${connection.status}").`,
        },
        { status: 400 }
      );
    }

    const queryResult = await storeContext.storeConvexClient.query(
      api.paymentGateways.listRefunds,
      {
        organizationId: storeContext.orgId,
        connectionId: connection.connectionId,
        status,
        providerPaymentId,
        from,
        to,
        search,
        page,
        limit,
      }
    );

    return NextResponse.json({
      success: true,
      refunds: queryResult.refunds,
      pagination: {
        page: queryResult.page,
        limit: queryResult.limit,
        total: queryResult.totalCount,
        hasMore: queryResult.hasMore,
      },
      kpis: queryResult.kpis,
      storeCurrency: queryResult.storeCurrency || "INR",
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err.message || "Failed to list PhonePe refunds.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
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

    const body = await req.json().catch(() => ({}));
    const paymentId = (body.payment_id || body.paymentId || "").trim();
    const requestedAmountMinor = body.amount !== undefined ? Number(body.amount) : undefined;
    const speed = body.speed || "normal";
    const notes = body.notes || {};
    const retryRefundId = String(body.retryRefundId || notes?.retryOfRefundId || notes?.retryRefundId || "").trim();

    if (!paymentId) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_PAYMENT_ID",
          error: "payment_id is required to process a refund.",
        },
        { status: 400 }
      );
    }

    // 1. Verify payment eligibility and refundable balance in store records
    const txnEligibility = await storeContext.storeConvexClient.query(
      api.paymentGateways.getTransactionForRefund,
      {
        organizationId: storeContext.orgId,
        providerPaymentId: paymentId,
      }
    );

    if (!txnEligibility) {
      return NextResponse.json(
        {
          success: false,
          code: "PAYMENT_NOT_FOUND",
          error: `Payment "${paymentId}" was not found in this store's transactions.`,
        },
        { status: 404 }
      );
    }

    if (!txnEligibility.isEligibleForRefund) {
      return NextResponse.json(
        {
          success: false,
          code: "PAYMENT_INELIGIBLE_FOR_REFUND",
          error: `Payment "${paymentId}" is not eligible for refund (current status: "${txnEligibility.status}", remaining balance: ₹${(txnEligibility.refundableBalanceMinor / 100).toFixed(2)}).`,
        },
        { status: 400 }
      );
    }

    // Determine refund amount in minor units
    let isPartialRefund = false;
    let effectiveAmountMinor = txnEligibility.refundableBalanceMinor;

    if (requestedAmountMinor !== undefined) {
      if (!Number.isInteger(requestedAmountMinor) || requestedAmountMinor <= 0) {
        return NextResponse.json(
          {
            success: false,
            code: "INVALID_REFUND_AMOUNT",
            error: "Refund amount must be a positive integer in minor units (paise).",
          },
          { status: 400 }
        );
      }
      if (requestedAmountMinor > txnEligibility.refundableBalanceMinor) {
        return NextResponse.json(
          {
            success: false,
            code: "REFUND_AMOUNT_EXCEEDS_BALANCE",
            error: `Requested refund of ₹${(requestedAmountMinor / 100).toFixed(2)} exceeds remaining refundable balance of ₹${(txnEligibility.refundableBalanceMinor / 100).toFixed(2)}.`,
          },
          { status: 400 }
        );
      }
      effectiveAmountMinor = requestedAmountMinor;
      isPartialRefund = requestedAmountMinor < txnEligibility.refundableBalanceMinor;
    }

    if (effectiveAmountMinor <= 0) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_REFUND_AMOUNT",
          error: "Refund amount must be greater than zero.",
        },
        { status: 400 }
      );
    }

    const idempotencyKey = (
      req.headers.get("idempotency-key") ||
      body.idempotencyKey ||
      body.receipt ||
      `ref_phonepe_${paymentId}_${effectiveAmountMinor}`
    ).trim();

    // 2. Pre-reserve refund in database: enforces balance check, race protection & idempotency
    let reservation: any;
    try {
      reservation = await storeContext.storeConvexClient.mutation(
        api.paymentGateways.reserveRefund,
        {
          organizationId: storeContext.orgId,
          connectionId: txnEligibility.connectionId,
          providerPaymentId: paymentId,
          amountMinor: effectiveAmountMinor,
          idempotencyKey,
          reason: notes?.reason || notes?.comment,
          speed: speed === "optimum" ? "optimum" : "normal",
          metadata: {
            ...notes,
            retryRefundId: retryRefundId || undefined,
            retryOfRefundId: retryRefundId || undefined,
            idempotencyKey,
          },
        }
      );
    } catch (reserveErr: any) {
      const msg = reserveErr?.message || "Refund reservation failed.";
      if (msg.includes("REFUND_IN_PROGRESS")) {
        return NextResponse.json(
          { success: false, code: "REFUND_IN_PROGRESS", error: msg },
          { status: 409 }
        );
      }
      if (msg.includes("REFUND_AMOUNT_EXCEEDS_BALANCE")) {
        return NextResponse.json(
          { success: false, code: "REFUND_AMOUNT_EXCEEDS_BALANCE", error: msg },
          { status: 400 }
        );
      }
      throw reserveErr;
    }

    if (reservation?.alreadyProcessed) {
      return NextResponse.json({
        success: true,
        message: "Refund already processed.",
        refund: {
          id: reservation.refundId,
          providerRefundId: reservation.providerRefundId,
          amountMinor: reservation.amountMinor,
          status: reservation.status,
        },
        idempotent: true,
      });
    }

    // 3. Resolve credentials for gateway connection
    const connection = await storeContext.storeConvexClient.query(
      api.paymentGateways.getConnectionCredentials,
      {
        connectionId: txnEligibility.connectionId,
        organizationId: storeContext.orgId,
      }
    );

    if (!connection || connection.status !== "connected") {
      if (reservation?.refundId) {
        await storeContext.storeConvexClient
          .mutation(api.paymentGateways.cancelReservedRefund, {
            refundId: reservation.refundId,
            errorCode: "CONNECTION_NOT_ACTIVE",
            errorMessage: "Associated PhonePe gateway connection is not active.",
          })
          .catch(() => {});
      }
      return NextResponse.json(
        {
          success: false,
          code: "CONNECTION_NOT_ACTIVE",
          error: "Associated PhonePe gateway connection is not active.",
        },
        { status: 400 }
      );
    }

    const decrypted = await decryptCredentials(connection.encryptedCredentials!);

    // 4. Call PhonePe API via polymorphic adapter
    const adapter = getPaymentAdapter("phonepe");
    let refundResult: any;
    try {
      const cleanNotes: Record<string, string> = {};
      if (notes && typeof notes === "object") {
        for (const [k, v] of Object.entries(notes)) {
          if (v !== undefined && v !== null) {
            cleanNotes[String(k).slice(0, 40)] = String(v).slice(0, 255);
          }
        }
      }
      if (idempotencyKey) {
        cleanNotes.idempotency_key = String(idempotencyKey).slice(0, 255);
      }

      const resolvedEnv =
        (connection.metadata as any)?.environment ||
        (connection.accountMode === "test" ? "sandbox" : "production") ||
        process.env.PHONEPE_ENVIRONMENT ||
        "sandbox";
      const resolvedAccountMode = connection.accountMode || (resolvedEnv === "production" ? "live" : "test");

      const origOrderId =
        txnEligibility.providerOrderId ||
        (txnEligibility.metadata as any)?.merchantOrderId ||
        (txnEligibility.metadata as any)?.originalMerchantOrderId ||
        (txnEligibility.metadata as any)?.merchantTransactionId ||
        (notes as any)?.originalMerchantOrderId ||
        paymentId;

      refundResult = await adapter.createRefund(
        {
          keyId:
            decrypted.keyId ||
            (decrypted as any).clientId ||
            (decrypted as any).client_id ||
            (decrypted as any).merchantId ||
            connection.providerAccountId ||
            process.env.PHONEPE_MERCHANT_ID ||
            "",
          keySecret:
            decrypted.keySecret ||
            (decrypted as any).clientSecret ||
            (decrypted as any).client_secret ||
            (decrypted as any).saltKey ||
            process.env.PHONEPE_SALT_KEY ||
            "",
          saltIndex:
            (decrypted as any).saltIndex ||
            (decrypted as any).clientVersion ||
            (decrypted as any).client_version ||
            (decrypted as any).keyIndex ||
            process.env.PHONEPE_SALT_INDEX ||
            "1",
          environment: resolvedEnv,
          accountMode: resolvedAccountMode,
        },
        paymentId,
        {
          amount: effectiveAmountMinor,
          notes: cleanNotes,
          originalMerchantOrderId: origOrderId,
        }
      );
    } catch (createErr: any) {
      if (reservation?.refundId) {
        await storeContext.storeConvexClient
          .mutation(api.paymentGateways.cancelReservedRefund, {
            refundId: reservation.refundId,
            errorCode: createErr?.code || "API_ERROR",
            errorMessage: createErr?.message,
          })
          .catch(() => {});
      }
      throw createErr;
    }

    // 5. Reconcile refund in database
    const recordResult = await storeContext.storeConvexClient.mutation(
      api.paymentGateways.recordRefund,
      {
        connectionId: connection.connectionId,
        transactionId: txnEligibility.transactionId,
        providerPaymentId: paymentId,
        providerRefundId: refundResult.providerRefundId,
        amountMinor: refundResult.amountMinor,
        currency: refundResult.currency,
        status: refundResult.status,
        providerStatus: refundResult.providerStatus,
        speed: refundResult.speed,
        reason: refundResult.reason,
        initiatedAt: refundResult.initiatedAt,
        processedAt: refundResult.processedAt,
        errorCode: refundResult.errorCode,
        errorMessage: refundResult.errorMessage,
        metadata: {
          ...refundResult.metadata,
          idempotencyKey,
          retryRefundId: retryRefundId || undefined,
        },
      }
    );

    const finalAmountMinor = refundResult.amountMinor || effectiveAmountMinor;

    return NextResponse.json({
      success: true,
      message: `Refund of ₹${(finalAmountMinor / 100).toFixed(2)} initiated successfully.`,
      refund: {
        refundId: recordResult.refundId,
        providerRefundId: refundResult.providerRefundId,
        providerPaymentId: paymentId,
        amountMinor: refundResult.amountMinor,
        currency: refundResult.currency,
        status: refundResult.status,
        providerStatus: refundResult.providerStatus,
        speed: refundResult.speed,
        reason: refundResult.reason,
        isPartial: isPartialRefund,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        code: err.code || "REFUND_ERROR",
        error: err.message || "Failed to process PhonePe refund.",
      },
      { status: err.status || 500 }
    );
  }
}

