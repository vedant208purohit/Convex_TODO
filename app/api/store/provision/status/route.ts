import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";
import { getRequestAuth, getRequestUserProfile } from "@/lib/clerkRequestAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function generateHmacSha256(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const messageData = encoder.encode(message);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign("HMAC", cryptoKey, messageData);
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Checks whether an asynchronously provisioned store backend (deployed via GitHub Actions)
 * has finished deploying its schema, initializing the organization, and ensuring the
 * authenticated Default Clerk owner exists in organizationUsers.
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
  const provisioningSecret =
    process.env.PROVISIONING_SECRET || "defx-pos-provisioning-secret-dev";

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
      if (masterStatus === "active" || !masterStatus) {
        // Ensure the creating Default Clerk user exists as an active admin/cashier
        // in the new store's organizationUsers table (idempotent). Otherwise
        // ConvexClientProvider shows "No Store Assigned" when currentMembership === null.
        // Note: GitHub Actions runner (pos-master) does not pass Default Clerk IDs into
        // organizations:create because Master and Default use separate Clerk instances.
        try {
          const user = await getRequestUserProfile(requestAuth);
          const timestamp = Date.now();
          const provisioningToken = await generateHmacSha256(
            provisioningSecret,
            `${slug}:${timestamp}`
          );
          await storeClient.mutation("organizationUsers:create" as any, {
            organizationId: storeOrg._id,
            userId: requestAuth.userId,
            firstName: user?.firstName || "",
            lastName: user?.lastName || "",
            email: user?.primaryEmailAddress?.emailAddress || "",
            userType: ["admin", "cashier"],
            status: "active",
            provisioningToken,
            timestamp,
          });
        } catch (memberErr: any) {
          console.warn(
            "[Store Provision Status] Could not ensure owner membership yet:",
            memberErr?.message || memberErr
          );
          return NextResponse.json({
            ready: false,
            status: masterStatus || "deploying",
          });
        }

        // Also ensure Master POS has the organization + owner membership registered (idempotent)
        try {
          const masterClient = new ConvexHttpClient(masterConvexUrl);
          const user = await getRequestUserProfile(requestAuth);
          let resolvedMasterOrg: any = await masterClient.query(
            "organizations:getBySlugForBridge" as any,
            { slug }
          );

          if (!resolvedMasterOrg?._id) {
            let derivedDeploymentId = "";
            try {
              derivedDeploymentId = new URL(deploymentUrl).hostname.split(".")[0] || "";
            } catch {
              derivedDeploymentId = "";
            }
            const regProjectId =
              url.searchParams.get("projectId")?.trim() || derivedDeploymentId;
            if (regProjectId && derivedDeploymentId) {
              const createdMasterOrgId = await masterClient.mutation(
                "organizations:registerStoreForBridge" as any,
                {
                  secret: provisioningSecret,
                  name: storeOrg.name || slug,
                  slug,
                  projectId: regProjectId,
                  deploymentId: derivedDeploymentId,
                  deploymentUrl,
                  ownerClerkId: requestAuth.userId,
                  country: storeOrg.country || undefined,
                  state: storeOrg.state || undefined,
                  city: storeOrg.city || undefined,
                  phone: storeOrg.phone || undefined,
                }
              );
              resolvedMasterOrg = { _id: createdMasterOrgId };
            }
          }

          if (resolvedMasterOrg?._id) {
            await masterClient.mutation("users:create" as any, {
              organizationId: resolvedMasterOrg._id,
              defaultClerkId: requestAuth.userId,
              firstName: user?.firstName || "",
              lastName: user?.lastName || "",
              email: user?.primaryEmailAddress?.emailAddress || "",
              role: "owner",
              status: "active",
              secret: provisioningSecret,
            });
          } else {
            return NextResponse.json({
              ready: false,
              status: masterStatus || "deploying",
            });
          }
        } catch (masterSyncErr: any) {
          console.warn(
            "[Store Provision Status] Master POS sync failed:",
            masterSyncErr?.message || masterSyncErr
          );
          return NextResponse.json({
            ready: false,
            status: masterStatus || "deploying",
          });
        }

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
