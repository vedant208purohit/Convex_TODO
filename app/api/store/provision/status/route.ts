import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";
import { getRequestAuth } from "@/lib/clerkRequestAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Checks whether an asynchronously provisioned store backend (deployed via GitHub Actions)
 * has finished deploying its schema, initializing the organization, and passing smoke tests.
 */
export async function GET(req: Request) {
  const requestAuth = await getRequestAuth(req);
  if (!requestAuth) {
    return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
  }

  const url = new URL(req.url);
  const slug = url.searchParams.get("slug")?.trim() || "";
  const deploymentUrl = url.searchParams.get("deploymentUrl")?.trim() || "";

  if (!slug || !deploymentUrl) {
    return NextResponse.json(
      { error: "Missing required query params: slug and deploymentUrl." },
      { status: 400 }
    );
  }

  const masterConvexUrl =
    process.env.MASTER_CONVEX_URL ||
    process.env.NEXT_PUBLIC_MASTER_CONVEX_URL ||
    "https://majestic-fox-670.convex.cloud";

  // 1. Check Master org status first so failures surface immediately
  let masterStatus: string | undefined;
  let masterError: string | undefined;
  try {
    const masterClient = new ConvexHttpClient(masterConvexUrl);
    const masterOrg: any = await masterClient.query(
      "organizations:getBySlugForBridge" as any,
      { slug }
    );
    if (masterOrg) {
      masterStatus = masterOrg.status;
      masterError = masterOrg.errorMessage;
      if (masterStatus === "failed") {
        return NextResponse.json({
          ready: false,
          status: "failed",
          error: masterError || "Store backend deployment failed in GitHub Actions.",
        });
      }
      if (masterStatus === "deploying" || masterStatus === "provisioning") {
        return NextResponse.json({
          ready: false,
          status: masterStatus,
        });
      }
    }
  } catch {
    // Non-fatal: continue to direct store deployment check
  }

  // 2. Verify schema & organization record actually exist on the new store deployment
  try {
    const storeClient = new ConvexHttpClient(deploymentUrl);
    const storeOrg: any = await storeClient.query("organizations:getBySlug" as any, {
      slug,
    });
    if (storeOrg && storeOrg._id) {
      // Only report ready once Master isn't still in a deploying/provisioning state
      if (masterStatus === "active" || !masterStatus) {
        return NextResponse.json({
          ready: true,
          status: "active",
          organizationId: storeOrg._id,
          deploymentUrl,
          slug,
        });
      }
    }
  } catch {
    // Schema/functions are still deploying — keep polling
  }

  return NextResponse.json({
    ready: false,
    status: masterStatus || "deploying",
  });
}
