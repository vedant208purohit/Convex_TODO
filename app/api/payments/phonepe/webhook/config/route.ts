import { NextRequest, NextResponse } from "next/server";
import { requireStoreAdminContext } from "../../../../../lib/payments/authHelper";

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

    const host =
      req.headers.get("x-forwarded-host") ||
      req.headers.get("host") ||
      "proper-butterfly-725.convex.cloud";
    const proto =
      req.headers.get("x-forwarded-proto") ||
      (host.includes("localhost") ? "http" : "https");

    const webhookUrl = `${proto}://${host}/api/payments/phonepe/webhook?store=${storeContext.slug || "default"}`;

    return NextResponse.json({
      success: true,
      webhookUrl,
      storeSlug: storeContext.slug || "default",
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err.message || "Failed to resolve PhonePe webhook configuration.",
      },
      { status: 500 }
    );
  }
}

