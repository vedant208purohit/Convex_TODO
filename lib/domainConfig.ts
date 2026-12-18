export type AppEnvironment = "localhost" | "development" | "production";

export const DOMAIN_CONTRACT = {
  localhost: {
    defaultOrigin: "http://localhost:3000",
    masterOrigin: "http://localhost:3001",
    defaultAliases: ["http://localhost:3000", "http://127.0.0.1:3000"],
    masterAliases: ["http://localhost:3001", "http://127.0.0.1:3001"],
  },
  development: {
    defaultOrigin: "https://dev-app.get-prest.com",
    masterOrigin: "https://dev.get-prest.com",
    defaultAliases: [
      "https://dev-app.get-prest.com",
      "https://dev-default.get-prest.com",
    ],
    masterAliases: [
      "https://dev.get-prest.com",
      "https://dev-new.get-prest.com",
    ],
  },
  production: {
    defaultOrigin: "https://app.get-prest.com",
    masterOrigin: "https://get-prest.com",
    defaultAliases: ["https://app.get-prest.com"],
    masterAliases: ["https://get-prest.com", "https://www.get-prest.com"],
  },
} as const;

export interface DomainContextOptions {
  hostname?: string | null;
  origin?: string | null;
  url?: string | null;
  env?: Record<string, string | undefined>;
}

export interface RedirectValidationOptions extends DomainContextOptions {
  fallbackPath?: string;
  allowCrossApp?: boolean;
}

export interface RedirectValidationResult {
  valid: boolean;
  url: string;
  environment: AppEnvironment;
  reason?: string;
}

const LOCALHOST_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
]);

const DEV_HOSTNAMES = new Set([
  "dev-app.get-prest.com",
  "dev-default.get-prest.com",
  "dev.get-prest.com",
  "dev-new.get-prest.com",
]);

const PROD_HOSTNAMES = new Set([
  "app.get-prest.com",
  "get-prest.com",
  "www.get-prest.com",
]);

function getEnvVars(
  override?: Record<string, string | undefined>,
): Record<string, string | undefined> {
  if (override) return override;
  if (typeof process !== "undefined" && process.env) {
    return process.env;
  }
  return {};
}

export function extractHostname(input?: string | null): string | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  try {
    const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    return parsed.hostname.toLowerCase();
  } catch {
    const withoutPort = trimmed.split("/")[0]?.split(":")[0]?.toLowerCase();
    return withoutPort || null;
  }
}

export function classifyHostname(hostname?: string | null): AppEnvironment | null {
  const host = extractHostname(hostname);
  if (!host) return null;

  if (LOCALHOST_HOSTNAMES.has(host) || host.endsWith(".localhost")) {
    return "localhost";
  }

  if (
    DEV_HOSTNAMES.has(host) ||
    (host.endsWith(".get-prest.com") &&
      (host.startsWith("dev-") ||
        host.startsWith("staging-") ||
        host.startsWith("preview-") ||
        host.endsWith(".dev.get-prest.com") ||
        host.endsWith(".staging.get-prest.com"))) ||
    host.endsWith(".pages.dev") ||
    host.endsWith(".workers.dev") ||
    host.endsWith(".vercel.app")
  ) {
    return "development";
  }

  if (PROD_HOSTNAMES.has(host)) {
    return "production";
  }

  return null;
}

function tryParseOrigin(input?: string | null): URL | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  try {
    const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    return new URL(withScheme);
  } catch {
    return null;
  }
}

export function detectEnvironment(
  options: DomainContextOptions = {},
): AppEnvironment {
  const explicitCandidates = [options.hostname, options.origin, options.url];
  for (const candidate of explicitCandidates) {
    const classified = classifyHostname(candidate);
    if (classified) return classified;
  }

  if (
    !options.hostname &&
    !options.origin &&
    !options.url &&
    typeof window !== "undefined" &&
    window.location?.hostname
  ) {
    const browserEnv = classifyHostname(window.location.hostname);
    if (browserEnv) return browserEnv;
  }

  const envVars = getEnvVars(options.env);
  const envUrlCandidates = [
    envVars.NEXT_PUBLIC_APP_URL,
    envVars.NEXT_PUBLIC_DEFAULT_APP_URL,
    envVars.NEXT_PUBLIC_MASTER_APP_URL,
    envVars.MASTER_POS_URL,
    envVars.NEXT_PUBLIC_MASTER_POS_URL,
    envVars.VERCEL_URL,
  ];

  for (const candidate of envUrlCandidates) {
    const classified = classifyHostname(candidate);
    if (classified) return classified;
  }

  const vercelEnv = envVars.VERCEL_ENV?.toLowerCase();
  if (vercelEnv === "production") return "production";
  if (vercelEnv === "preview" || vercelEnv === "development") {
    return "development";
  }

  const nextjsEnv = envVars.NEXTJS_ENV?.toLowerCase();
  if (nextjsEnv === "production") return "production";
  if (nextjsEnv === "development") return "development";

  const nodeEnv = envVars.NODE_ENV?.toLowerCase();
  if (nodeEnv === "production") return "production";
  if (nodeEnv === "development" || nodeEnv === "test") return "localhost";

  return "localhost";
}

/**
 * Resolves the server-side child Convex deployment environment ("dev" | "prod").
 * Never infers "prod" solely from a missing environment variable.
 */
export function resolveServerDeploymentEnvironment(request?: Request): "dev" | "prod" {
  const hostHeader =
    request?.headers?.get("x-forwarded-host") ||
    request?.headers?.get("host") ||
    undefined;
  const hostClassified = classifyHostname(hostHeader);
  if (hostClassified === "production") return "prod";
  if (hostClassified === "development" || hostClassified === "localhost") return "dev";

  const urlClassified = classifyHostname(request?.url);
  if (urlClassified === "production") return "prod";
  if (urlClassified === "development" || urlClassified === "localhost") return "dev";

  const detected = detectEnvironment({ url: request?.url });
  return detected === "production" ? "prod" : "dev";
}

export function getDefaultAppUrl(options: DomainContextOptions = {}): string {
  const detectedEnv = detectEnvironment(options);
  if (detectedEnv !== "localhost") {
    return DOMAIN_CONTRACT[detectedEnv].defaultOrigin;
  }

  const envVars = getEnvVars(options.env);
  const localCandidates = [
    options.origin,
    options.url,
    typeof window !== "undefined" ? window.location?.origin : undefined,
    envVars.NEXT_PUBLIC_APP_URL,
    envVars.NEXT_PUBLIC_DEFAULT_APP_URL,
  ];

  for (const candidate of localCandidates) {
    const parsed = tryParseOrigin(candidate);
    if (parsed && classifyHostname(parsed.hostname) === "localhost") {
      return parsed.origin;
    }
  }

  return DOMAIN_CONTRACT.localhost.defaultOrigin;
}

export function getMasterAppUrl(options: DomainContextOptions = {}): string {
  const detectedEnv = detectEnvironment(options);
  const envVars = getEnvVars(options.env);
  const configuredMaster =
    envVars.MASTER_POS_URL ||
    envVars.NEXT_PUBLIC_MASTER_APP_URL ||
    envVars.NEXT_PUBLIC_MASTER_POS_URL;

  if (configuredMaster) {
    const parsed = tryParseOrigin(configuredMaster);
    if (parsed) {
      const classified = classifyHostname(parsed.hostname);
      if (
        detectedEnv === "localhost" &&
        (classified === "localhost" || parsed.hostname.endsWith(".internal"))
      ) {
        return parsed.origin;
      }
      if (classified === detectedEnv) {
        return parsed.origin;
      }
    }
  }

  return DOMAIN_CONTRACT[detectedEnv].masterOrigin;
}

export function getAllowedOrigins(
  env: AppEnvironment,
  options: { currentOrigin?: string | null; allowCrossApp?: boolean } = {},
): string[] {
  const allowed = new Set<string>(DOMAIN_CONTRACT[env].defaultAliases);

  if (options.allowCrossApp) {
    for (const origin of DOMAIN_CONTRACT[env].masterAliases) {
      allowed.add(origin);
    }
  }

  if (env === "localhost" && options.currentOrigin) {
    const parsed = tryParseOrigin(options.currentOrigin);
    if (
      parsed &&
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      classifyHostname(parsed.hostname) === "localhost"
    ) {
      allowed.add(parsed.origin);
    }
  }

  return Array.from(allowed);
}

export function validateRedirectUrl(
  candidate: string | null | undefined,
  options: RedirectValidationOptions = {},
): RedirectValidationResult {
  const environment = detectEnvironment(options);
  const fallbackPath = options.fallbackPath ?? "/dashboard";
  const defaultOrigin = getDefaultAppUrl(options);

  if (!candidate || typeof candidate !== "string") {
    return {
      valid: false,
      url: fallbackPath,
      environment,
      reason: "empty_redirect_url",
    };
  }

  const trimmed = candidate.trim();
  if (!trimmed || /[\x00-\x1f\x7f]/.test(trimmed) || trimmed.includes("\\")) {
    return {
      valid: false,
      url: fallbackPath,
      environment,
      reason: "unsafe_characters",
    };
  }

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//")) {
      return {
        valid: false,
        url: fallbackPath,
        environment,
        reason: "protocol_relative_redirect",
      };
    }

    try {
      const parsed = new URL(trimmed, defaultOrigin);
      if (parsed.origin !== defaultOrigin || parsed.username || parsed.password) {
        return {
          valid: false,
          url: fallbackPath,
          environment,
          reason: "invalid_relative_redirect",
        };
      }
      return {
        valid: true,
        url: `${parsed.pathname}${parsed.search}${parsed.hash}`,
        environment,
      };
    } catch {
      return {
        valid: false,
        url: fallbackPath,
        environment,
        reason: "malformed_relative_redirect",
      };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      url: fallbackPath,
      environment,
      reason: "malformed_url",
    };
  }

  const allowedProtocols =
    environment === "localhost" ? ["http:", "https:"] : ["https:"];
  if (!allowedProtocols.includes(parsed.protocol)) {
    return {
      valid: false,
      url: fallbackPath,
      environment,
      reason: "disallowed_protocol",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      url: fallbackPath,
      environment,
      reason: "embedded_credentials",
    };
  }

  const currentOrigin =
    options.origin ??
    (typeof window !== "undefined" ? window.location?.origin : undefined);

  const allowedOrigins = getAllowedOrigins(environment, {
    currentOrigin,
    allowCrossApp: options.allowCrossApp,
  });

  if (!allowedOrigins.includes(parsed.origin)) {
    return {
      valid: false,
      url: fallbackPath,
      environment,
      reason: "disallowed_origin",
    };
  }

  return {
    valid: true,
    url: parsed.toString(),
    environment,
  };
}

export function sanitizeRedirectUrl(
  candidate: string | null | undefined,
  options: RedirectValidationOptions = {},
): string {
  return validateRedirectUrl(candidate, options).url;
}
