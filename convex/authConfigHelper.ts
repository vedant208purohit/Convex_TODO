const DEV_CLERK_HOST_SUFFIX = ".clerk.accounts.dev";
const KNOWN_PROD_CLERK_ISSUERS = new Set([
  "https://clerk.app.get-prest.com",
  "https://clerk.new-app.get-prest.com",
]);

function normalizeIssuer(raw?: string): string | null {
  const trimmed = raw?.trim().replace(/\/+$/, "");
  return trimmed || null;
}

export function isDevClerkIssuer(issuer: string): boolean {
  try {
    const host = new URL(issuer).hostname.toLowerCase();
    return host.endsWith(DEV_CLERK_HOST_SUFFIX);
  } catch {
    return false;
  }
}

export function isProdClerkIssuer(issuer: string): boolean {
  const normalized = issuer.trim().replace(/\/+$/, "").toLowerCase();
  if (KNOWN_PROD_CLERK_ISSUERS.has(normalized)) return true;
  try {
    const host = new URL(normalized).hostname.toLowerCase();
    return host.startsWith("clerk.") && host.endsWith(".get-prest.com");
  } catch {
    return false;
  }
}

export function buildChildAuthConfig(
  envVars: Record<string, string | undefined> = process.env
) {
  const envIssuer = normalizeIssuer(envVars.CLERK_JWT_ISSUER_DOMAIN);
  if (!envIssuer) {
    throw new Error(
      "CLERK_JWT_ISSUER_DOMAIN must be configured for child Convex deployment."
    );
  }

  const masterIssuer = normalizeIssuer(envVars.MASTER_CLERK_JWT_ISSUER_DOMAIN);
  const reviewerIssuer = normalizeIssuer(envVars.CONVEX_SITE_URL);
  const explicitEnv = (envVars.DEFX_ENVIRONMENT || "").trim().toLowerCase();

  const isProdTarget =
    explicitEnv === "production" || isProdClerkIssuer(envIssuer);
  const isDevTarget =
    explicitEnv === "development" || isDevClerkIssuer(envIssuer);

  if (isProdTarget && isDevClerkIssuer(envIssuer)) {
    throw new Error(
      `Invalid Clerk configuration: Development issuer "${envIssuer}" is forbidden in Production.`
    );
  }
  if (isDevTarget && isProdClerkIssuer(envIssuer)) {
    throw new Error(
      `Invalid Clerk configuration: Production issuer "${envIssuer}" is forbidden in Development.`
    );
  }

  if (masterIssuer) {
    if (isProdTarget && isDevClerkIssuer(masterIssuer)) {
      throw new Error(
        `Invalid Clerk configuration: Development Master issuer "${masterIssuer}" is forbidden in Production.`
      );
    }
    if (isDevTarget && isProdClerkIssuer(masterIssuer)) {
      throw new Error(
        `Invalid Clerk configuration: Production Master issuer "${masterIssuer}" is forbidden in Development.`
      );
    }
  }

  const domains = new Set<string>([envIssuer]);
  if (masterIssuer) {
    domains.add(masterIssuer);
  }
  if (reviewerIssuer) {
    domains.add(reviewerIssuer);
  }

  return {
    providers: Array.from(domains).map((domain) => ({
      domain,
      applicationID: "convex",
    })),
  };
}
