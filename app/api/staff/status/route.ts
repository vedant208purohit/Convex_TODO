import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import crypto from "crypto";

/**
 * Syncs the authenticated user's store-specific membership status (e.g. "active"
 * after accepting an invitation) back to Master POS so multi-store resolution
 * and StoreSelectorModal stay up to date.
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

    const bridgeSecret = process.env.BRIDGE_SECRET;
    if (!bridgeSecret) {
      return NextResponse.json(
        { success: true, skipped: true },
        { status: 200 }
      );
    }

    const masterBaseUrl =
      process.env.MASTER_POS_URL ||
      process.env.NEXT_PUBLIC_MASTER_POS_URL ||
      "http://localhost:3001";

    let email: string | undefined;
    try {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress;
    } catch {
      email = undefined;
    }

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
        cache: "no-store",
      }
    );

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(
      { success: res.ok, ...data },
      { status: res.ok ? 200 : res.status }
    );
  } catch (error) {
    console.warn("[Staff Status Sync Warning]", error);
    return NextResponse.json(
      { success: false, error: "Failed to sync staff status." },
      { status: 500 }
    );
  }
}
