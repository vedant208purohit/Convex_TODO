export type AcceptanceStage =
  | "verifying_invitation"
  | "invitation_verified"
  | "activating_employee"
  | "syncing_master_membership"
  | "initializing_store"
  | "loading_permissions"
  | "completed"
  | "failed";

export interface InvitationAcceptanceParams {
  organizationId: string;
  slug?: string;
  alreadyActiveInStore?: boolean;
  acceptStoreInvitation: () => Promise<unknown>;
  syncMasterStatus: (slug: string) => Promise<{ ok: boolean; error?: string }>;
  onStageChange?: (stage: AcceptanceStage) => void;
  onCompleteNavigate?: () => void;
}

export interface InvitationAcceptanceResult {
  ok: boolean;
  storeActivated: boolean;
  masterSynced: boolean;
  stage: AcceptanceStage;
  error?: string;
}

function logStage(stage: string, meta?: Record<string, unknown>) {
  console.info(`[INVITATION_ACCEPTANCE] ${stage}`, meta ?? {});
}

function logStageError(stage: string, error: string, meta?: Record<string, unknown>) {
  console.error(`[INVITATION_ACCEPTANCE_ERROR] ${stage}`, {
    error,
    retryable: true,
    ...(meta ?? {}),
  });
}

/**
 * Executes the complete, retry-safe employee invitation acceptance lifecycle:
 * Store activation -> Master membership status sync -> Post-acceptance navigation.
 * Never swallows Master sync failures and never repeats store activation if it
 * already succeeded on a prior attempt.
 */
export async function executeInvitationAcceptance({
  organizationId,
  slug,
  alreadyActiveInStore = false,
  acceptStoreInvitation,
  syncMasterStatus,
  onStageChange,
  onCompleteNavigate,
}: InvitationAcceptanceParams): Promise<InvitationAcceptanceResult> {
  let storeActivated = Boolean(alreadyActiveInStore);
  let masterSynced = false;

  logStage("INVITATION_VERIFIED", { organizationId, slug });
  logStage("STORE_MEMBERSHIP_RESOLVED", { organizationId, slug });

  try {
    if (!storeActivated) {
      onStageChange?.("activating_employee");
      logStage("STORE_EMPLOYEE_ACTIVATION_STARTED", { organizationId, slug });
      await acceptStoreInvitation();
      storeActivated = true;
      logStage("STORE_EMPLOYEE_ACTIVATION_COMPLETED", { organizationId, slug });
    }

    if (slug) {
      onStageChange?.("syncing_master_membership");
      logStage("MASTER_SYNC_STARTED", { organizationId, slug });
      const syncRes = await syncMasterStatus(slug);
      if (!syncRes.ok) {
        const msg =
          syncRes.error ||
          "Failed to synchronize membership status with Master registry. Please retry.";
        logStageError("MASTER_SYNC_FAILED", msg, { organizationId, slug });
        onStageChange?.("failed");
        return {
          ok: false,
          storeActivated,
          masterSynced: false,
          stage: "failed",
          error: msg,
        };
      }
      masterSynced = true;
      logStage("MASTER_SYNC_COMPLETED", { organizationId, slug });
    } else {
      masterSynced = true;
    }

    logStage("INVITATION_ACCEPTANCE_COMPLETED", { organizationId, slug });
    onStageChange?.("initializing_store");
    logStage("STORE_CONTEXT_INITIALIZATION_STARTED", { organizationId, slug });
    onStageChange?.("completed");
    logStage("FINAL_REDIRECT_STARTED", { organizationId, slug });
    onCompleteNavigate?.();
    logStage("FINAL_REDIRECT_COMPLETED", { organizationId, slug });

    return {
      ok: true,
      storeActivated,
      masterSynced,
      stage: "completed",
    };
  } catch (err: any) {
    const message =
      err?.message || "Failed to accept invitation. Please try again.";
    logStageError(
      storeActivated ? "MASTER_SYNC_FAILED" : "STORE_EMPLOYEE_ACTIVATION_FAILED",
      message,
      { organizationId, slug, storeActivated }
    );
    onStageChange?.("failed");
    return {
      ok: false,
      storeActivated,
      masterSynced,
      stage: "failed",
      error: message,
    };
  }
}
