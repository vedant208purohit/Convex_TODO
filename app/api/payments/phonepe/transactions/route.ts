import { NextRequest, NextResponse } from "next/server";
import { requireStoreAdminContext } from "../../../../lib/payments/authHelper";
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
    const method = searchParams.get("method") || undefined;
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
      api.paymentGateways.listTransactions,
      {
        organizationId: storeContext.orgId,
        connectionId: connection.connectionId,
        status,
        method,
        search,
        from,
        to,
        page,
        limit,
      }
    );

    return NextResponse.json({
      success: true,
      transactions: queryResult.transactions,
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
        error: err.message || "Failed to list PhonePe transactions.",
      },
      { status: 500 }
    );
  }
}

