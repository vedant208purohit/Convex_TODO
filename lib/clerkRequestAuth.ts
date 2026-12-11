import { auth, createClerkClient, currentUser, verifyToken } from "@clerk/nextjs/server";
import { log } from "@/lib/logger";

/**
 * Request authentication shared by API routes that serve both the web app
 * (Clerk session cookie) and native clients such as defx-pos-mobile, which
 * send `Authorization: Bearer <Clerk session token>`.
 */

export type RequestAuthSource = "cookie" | "bearer";

export interface RequestAuth {
  userId: string;
  source: RequestAuthSource;
}

export function getBearerToken(request?: Request): string | null {
  const header = request?.headers?.get("authorization");
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token ? token : null;
}

export async function getRequestAuth(request?: Request): Promise<RequestAuth | null> {
  try {
    const { userId } = await auth();
    if (userId) return { userId, source: "cookie" };
  } catch (error) {
    log.warn("Clerk auth() unavailable for request", {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const token = getBearerToken(request);
  if (!token) return null;

  const secretKey = process.env.CLERK_SECRET_KEY;
  const jwtKey = process.env.CLERK_JWT_KEY;
  if (!secretKey && !jwtKey) {
    console.error("CLERK_SECRET_KEY is not configured; cannot verify Bearer token.");
    return null;
  }

  try {
    // Narrow to the fields we use; Clerk's JwtPayload type does not resolve cleanly here.
    const result = (await verifyToken(token, {
      ...(secretKey ? { secretKey } : {}),
      ...(jwtKey ? { jwtKey } : {}),
    })) as { data?: { sub?: string }; errors?: Error[] };
    if (result.errors) {
      log.warn("Request rejected: invalid Bearer token", {
        reason: result.errors[0]?.message,
      });
      return null;
    }
    const sub = result.data?.sub;
    if (!sub) {
      log.warn("Request rejected: Bearer token has no subject");
      return null;
    }
    return { userId: sub, source: "bearer" };
  } catch (error) {
    log.warn("Request rejected: Bearer token verification failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

export async function getAuthenticatedUserId(request?: Request): Promise<string | null> {
  return (await getRequestAuth(request))?.userId ?? null;
}

export interface RequestUserProfile {
  firstName?: string | null;
  lastName?: string | null;
  primaryEmailAddress?: { emailAddress?: string | null } | null;
}

/**
 * Loads the Clerk user's profile. Cookie requests use currentUser(); Bearer
 * requests have no cookie session, so the user is fetched with the secret key.
 */
export async function getRequestUserProfile(
  requestAuth: RequestAuth,
): Promise<RequestUserProfile | null> {
  try {
    if (requestAuth.source === "cookie") {
      return await currentUser();
    }
    const secretKey = process.env.CLERK_SECRET_KEY;
    if (!secretKey) return null;
    return await createClerkClient({ secretKey }).users.getUser(requestAuth.userId);
  } catch (error) {
    log.warn("Could not load Clerk user profile", {
      source: requestAuth.source,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
