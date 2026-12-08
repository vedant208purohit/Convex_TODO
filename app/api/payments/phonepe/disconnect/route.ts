import { NextRequest, NextResponse } from "next/server";
import { requireStoreAdminContext } from "../../../../lib/payments/authHelper";
import { api } from "../../../../../convex/_generated/api";

export const dynamic = "force-dynamic";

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

    const result = await storeContext.storeConvexClient.mutation(
      api.paymentGateways.disconnectGatewayConnection,
      {
        organizationId: storeContext.orgId,
        provider: "phonepe",
      }
    );

    return NextResponse.json({
      success: true,
      message: "PhonePe gateway disconnected successfully.",
      result,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err.message || "Failed to disconnect PhonePe gateway.",
      },
      { status: 500 }
    );
  }
}

