export interface StoreConnectionFailureMeta {
  deploymentStatus?: string;
  environment?: string;
  storeName?: string;
  storeSlug?: string;
  releaseTag?: string;
  failedStage?: string;
  failedAt?: number;
  errorMessage?: string;
  workflowRunUrl?: string;
}

export function isSuperadminRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === "/superadmin" || pathname.startsWith("/superadmin/");
}

export function classifyStoreResolutionError(
  resStatus: number,
  data: Record<string, any> | null | undefined
): {
  errorCode: string;
  errorMessage: string;
  meta: StoreConnectionFailureMeta | null;
} {
  const payload = data || {};
  const deploymentStatus =
    typeof payload.deploymentStatus === "string"
      ? payload.deploymentStatus.toLowerCase()
      : undefined;

  const meta: StoreConnectionFailureMeta | null =
    deploymentStatus ||
    payload.organization ||
    payload.errorMessage ||
    payload.failedStage ||
    payload.releaseTag
      ? {
          deploymentStatus,
          environment: typeof payload.environment === "string" ? payload.environment : undefined,
          storeName:
            typeof payload.organization?.name === "string"
              ? payload.organization.name
              : undefined,
          storeSlug:
            typeof payload.organization?.slug === "string"
              ? payload.organization.slug
              : undefined,
          releaseTag: typeof payload.releaseTag === "string" ? payload.releaseTag : undefined,
          failedStage: typeof payload.failedStage === "string" ? payload.failedStage : undefined,
          failedAt: typeof payload.failedAt === "number" ? payload.failedAt : undefined,
          errorMessage:
            typeof payload.errorMessage === "string" ? payload.errorMessage : undefined,
          workflowRunUrl:
            typeof payload.workflowRunUrl === "string" ? payload.workflowRunUrl : undefined,
        }
      : null;

  if (payload.code === "STORE_NOT_ASSIGNED" || resStatus === 404) {
    return {
      errorCode: "STORE_NOT_ASSIGNED",
      errorMessage:
        "You do not have any assigned store or your access has been revoked. Please contact the store owner.",
      meta,
    };
  }

  if (payload.code === "ACCOUNT_INACTIVE") {
    return {
      errorCode: "ACCOUNT_INACTIVE",
      errorMessage: "Your staff account has been deactivated. Please contact your administrator.",
      meta,
    };
  }

  if (payload.code === "GATEWAY_TIMEOUT") {
    return {
      errorCode: "GATEWAY_TIMEOUT",
      errorMessage: "Connecting to store directory timed out. Please click Retry Connection.",
      meta,
    };
  }

  if (payload.code === "DEPLOYMENT_FAILED" || deploymentStatus === "failed") {
    return {
      errorCode: "DEPLOYMENT_FAILED",
      errorMessage:
        (typeof payload.errorMessage === "string" && payload.errorMessage) ||
        (typeof payload.error === "string" && payload.error) ||
        "The latest deployment for this store failed.",
      meta,
    };
  }

  if (payload.code === "DEPLOYMENT_DEPLOYING" || deploymentStatus === "deploying") {
    return {
      errorCode: "DEPLOYMENT_DEPLOYING",
      errorMessage: "A backend deployment is currently in progress for this store.",
      meta,
    };
  }

  if (payload.code === "DEPLOYMENT_PROVISIONING" || deploymentStatus === "provisioning") {
    return {
      errorCode: "DEPLOYMENT_PROVISIONING",
      errorMessage: "Your store database is currently provisioning. Please wait a few moments.",
      meta,
    };
  }

  if (
    payload.code === "DEPLOYMENT_NOT_CONFIGURED" ||
    payload.code === "ENVIRONMENT_NOT_READY" ||
    deploymentStatus === "not_configured"
  ) {
    return {
      errorCode: "DEPLOYMENT_NOT_CONFIGURED",
      errorMessage:
        (typeof payload.error === "string" && payload.error) ||
        "This store environment is not yet configured or initialized.",
      meta,
    };
  }

  if (payload.code === "DEPLOYMENT_UNAVAILABLE") {
    return {
      errorCode: "DEPLOYMENT_PROVISIONING",
      errorMessage:
        (typeof payload.error === "string" && payload.error) ||
        "Your store database is currently provisioning. Please wait a few moments.",
      meta,
    };
  }

  return {
    errorCode: typeof payload.code === "string" ? payload.code : "UNKNOWN_ERROR",
    errorMessage:
      (typeof payload.error === "string" && payload.error) ||
      "Failed to resolve your store database.",
    meta,
  };
}
