import { NextResponse } from "next/server";
import { getRequestAuth, getRequestUserProfile } from "@/lib/clerkRequestAuth";

export type DeploymentEnvironment = "dev" | "prod";

export interface SuperadminAllowlistConfig {
  emails: Set<string>;
  userIds: Set<string>;
  prodEmails: Set<string>;
  prodUserIds: Set<string>;
}

function parseCsvSet(raw: string | undefined, lowercase = false): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((s) => (lowercase ? s.trim().toLowerCase() : s.trim()))
      .filter(Boolean)
  );
}

export function getSuperadminAllowlistConfig(): SuperadminAllowlistConfig {
  return {
    emails: parseCsvSet(process.env.SUPERADMIN_EMAILS, true),
    userIds: parseCsvSet(process.env.SUPERADMIN_USER_IDS, false),
    prodEmails: parseCsvSet(process.env.SUPERADMIN_PROD_EMAILS, true),
    prodUserIds: parseCsvSet(process.env.SUPERADMIN_PROD_USER_IDS, false),
  };
}

export function isSuperadminAuthorized(
  params: { userId: string; email?: string | null; environment: DeploymentEnvironment },
  config: SuperadminAllowlistConfig = getSuperadminAllowlistConfig()
): { authorized: boolean; reason?: string } {
  const hasBaseAllowlist = config.emails.size > 0 || config.userIds.size > 0;
  if (!hasBaseAllowlist) {
    return {
      authorized: false,
      reason: "Server misconfiguration: SUPERADMIN_EMAILS or SUPERADMIN_USER_IDS is not configured.",
    };
  }

  const normalizedEmail = params.email?.trim().toLowerCase() || "";
  const isBaseAllowed =
    config.userIds.has(params.userId) ||
    (Boolean(normalizedEmail) && config.emails.has(normalizedEmail));

  if (!isBaseAllowed) {
    return {
      authorized: false,
      reason: "Forbidden: User is not in the Superadmin allowlist.",
    };
  }

  if (params.environment === "prod") {
    const hasProdOverride = config.prodEmails.size > 0 || config.prodUserIds.size > 0;
    if (hasProdOverride) {
      const isProdAllowed =
        config.prodUserIds.has(params.userId) ||
        (Boolean(normalizedEmail) && config.prodEmails.has(normalizedEmail));
      if (!isProdAllowed) {
        return {
          authorized: false,
          reason: "Forbidden: User is not authorized for Production deployments.",
        };
      }
    }
  }

  return { authorized: true };
}

export async function requireSuperadmin(
  req: Request,
  environment: DeploymentEnvironment
): Promise<
  | { ok: true; userId: string; email: string | null }
  | { ok: false; response: NextResponse }
> {
  const config = getSuperadminAllowlistConfig();
  if (config.emails.size === 0 && config.userIds.size === 0) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Server configuration error: Superadmin allowlist is not configured." },
        { status: 500 }
      ),
    };
  }

  const auth = await getRequestAuth(req);
  if (!auth) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 }),
    };
  }

  const profile = await getRequestUserProfile(auth);
  const email = profile?.primaryEmailAddress?.emailAddress ?? null;

  const check = isSuperadminAuthorized(
    { userId: auth.userId, email, environment },
    config
  );

  if (!check.authorized) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: check.reason || "Forbidden: Superadmin access required." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, userId: auth.userId, email };
}
