import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import crypto from "crypto";

/**
 * Syncs the authenticated user's store-specific membership status (e.g. "active"
 * after accepting an invitation) back to Master POS so multi-store resolution
 * and Master database records stay consistent.
 *
 * Uses the HTTP bridge (/api/bridge/staff/status) first and falls back to the
 * Master Convex deployment directly (PROVISIONING_SECRET) if the HTTP bridge
 * is unreachable, returning 502 if both fail.
 */
export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    const slug = typeof body?.slug === "string" ? body.slug.trim() : "";
    const status = body?.status;

    if (!slug || (status !== "active" && status !== "inactive" && status !== "invited")) {
      return NextResponse.json(
        { success: false, error: "Missing slug or invalid status.", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    let email: string | undefined;
    try {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress;
    } catch {
      email = undefined;
    }

    const bridgeSecret = process.env.BRIDGE_SECRET;
    const masterBaseUrl =
      process.env.MASTER_POS_URL ||
      process.env.NEXT_PUBLIC_MASTER_POS_URL ||
      "http://localhost:3001";

    let bridgeError: string | null = null;
    if (bridgeSecret) {
      try {
        const timestamp = Date.now();
        const signature = crypto
          .createHmac("sha256", bridgeSecret)
          .update(`${slug}:${timestamp}`)
          .digest("hex");

        const res = await fetch(
          `${masterBaseUrl.replace(/\/$/, "")}/api/bridge/staff/status`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-bridge-signature": signature,
              "x-bridge-timestamp": timestamp.toString(),
            },
            body: JSON.stringify({
              slug,
              defaultClerkId: userId,
              email,
              status,
            }),
            signal: AbortSignal.timeout(8000),
            cache: "no-store",
          }
        );

        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success) {
          return NextResponse.json({ success: true, ...data }, { status: 200 });
        }
        bridgeError = data?.error || `HTTP ${res.status}`;
      } catch (err: any) {
        bridgeError = err?.message || "Master HTTP bridge unreachable";
      }
    }

    // Fallback: direct Master Convex mutation using server-side PROVISIONING_SECRET
    const masterConvexUrl =
      process.env.MASTER_CONVEX_URL ||
      process.env.NEXT_PUBLIC_MASTER_CONVEX_URL;
    const provisioningSecret =
      process.env.PROVISIONING_SECRET || "defx-pos-provisioning-secret-dev";

    if (masterConvexUrl) {
      try {
        const masterClient = new ConvexHttpClient(masterConvexUrl);
        const result: any = await masterClient.mutation(
          "users:syncMembershipStatusForBridge" as any,
          {
            secret: provisioningSecret,
            slug,
            defaultClerkId: userId,
            email,
            status,
          }
        );
        if (result?.success) {
          return NextResponse.json({ success: true, ...result }, { status: 200 });
        }
      } catch (convexErr: any) {
        console.error("[Staff Status Sync Error]", convexErr);
        return NextResponse.json(
          {
            success: false,
            error:
              convexErr?.message ||
              bridgeError ||
              "Failed to synchronize status with Master database.",
            code: "MASTER_STATUS_SYNC_FAILED",
          },
          { status: 502 }
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: bridgeError || "Master synchronization service unavailable.",
        code: "MASTER_STATUS_SYNC_FAILED",
      },
      { status: 502 }
    );
  } catch (error) {
    console.warn("[Staff Status Sync Warning]", error);
    return NextResponse.json(
      { success: false, error: "Failed to sync staff status." },
      { status: 500 }
    );
  }
}
