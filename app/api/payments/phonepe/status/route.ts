import { NextRequest, NextResponse } from "next/server";
import { requireStoreAdminContext } from "../../../../lib/payments/authHelper";
import { api } from "../../../../../convex/_generated/api";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const storeContext = await requireStoreAdminContext(req);

    const connections = await storeContext.storeConvexClient.query(
      api.paymentGateways.listConnections,
      {
        organizationId: storeContext.orgId as any,
        provider: "phonepe",
      }
    );

    const activeConn = connections.find((c: any) => c.status === "connected") || connections[0] || null;

    return NextResponse.json({
      success: true,
      provider: "phonepe",
      connected: Boolean(activeConn && activeConn.status === "connected"),
      connection: activeConn
        ? {
            id: activeConn._id,
            status: activeConn.status,
            accountMode: activeConn.accountMode,
            merchantName: activeConn.merchantName,
            providerAccountId: activeConn.providerAccountId,
            maskedKeyId: activeConn.maskedKeyId,
            connectedAt: activeConn.connectedAt,
            lastVerifiedAt: activeConn.lastVerifiedAt,
          }
        : null,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err.message || "Failed to fetch PhonePe connection status.",
      },
      { status: err.status || 401 }
    );
  }
}

