import { describe, expect, test, vi } from "vitest";
import {
  AcceptanceStage,
  executeInvitationAcceptance,
} from "./invitationAcceptance";

describe("executeInvitationAcceptance lifecycle & retry safety", () => {
  test("completes store activation, master sync, and navigation in order", async () => {
    const stages: AcceptanceStage[] = [];
    const acceptStoreInvitation = vi.fn().mockResolvedValue({ success: true, status: "active" });
    const syncMasterStatus = vi.fn().mockResolvedValue({ ok: true });
    const onCompleteNavigate = vi.fn();

    const result = await executeInvitationAcceptance({
      organizationId: "org_vedant_test",
      slug: "vedant-test",
      acceptStoreInvitation,
      syncMasterStatus,
      onStageChange: (s) => stages.push(s),
      onCompleteNavigate,
    });

    expect(result).toEqual({
      ok: true,
      storeActivated: true,
      masterSynced: true,
      stage: "completed",
    });
    expect(acceptStoreInvitation).toHaveBeenCalledTimes(1);
    expect(syncMasterStatus).toHaveBeenCalledWith("vedant-test");
    expect(onCompleteNavigate).toHaveBeenCalledTimes(1);
    expect(stages).toEqual([
      "activating_employee",
      "syncing_master_membership",
      "initializing_store",
      "completed",
    ]);
  });

  test("preserves storeActivated=true when Master sync fails and skips store re-activation on retry", async () => {
    const acceptStoreInvitation = vi.fn().mockResolvedValue({ success: true });
    const syncMasterStatus = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: "Master bridge timeout" })
      .mockResolvedValueOnce({ ok: true });
    const onCompleteNavigate = vi.fn();

    const firstAttempt = await executeInvitationAcceptance({
      organizationId: "org_b",
      slug: "store-b",
      acceptStoreInvitation,
      syncMasterStatus,
      onCompleteNavigate,
    });

    expect(firstAttempt.ok).toBe(false);
    expect(firstAttempt.storeActivated).toBe(true);
    expect(firstAttempt.masterSynced).toBe(false);
    expect(firstAttempt.stage).toBe("failed");
    expect(firstAttempt.error).toBe("Master bridge timeout");
    expect(onCompleteNavigate).not.toHaveBeenCalled();

    // Retry with alreadyActiveInStore: true -> must NOT re-call acceptStoreInvitation
    const retryAttempt = await executeInvitationAcceptance({
      organizationId: "org_b",
      slug: "store-b",
      alreadyActiveInStore: firstAttempt.storeActivated,
      acceptStoreInvitation,
      syncMasterStatus,
      onCompleteNavigate,
    });

    expect(retryAttempt.ok).toBe(true);
    expect(retryAttempt.masterSynced).toBe(true);
    expect(acceptStoreInvitation).toHaveBeenCalledTimes(1);
    expect(syncMasterStatus).toHaveBeenCalledTimes(2);
    expect(onCompleteNavigate).toHaveBeenCalledTimes(1);
  });

  test("handles store activation failure without calling Master sync or navigating", async () => {
    const acceptStoreInvitation = vi
      .fn()
      .mockRejectedValue(new Error("This store invitation has been revoked."));
    const syncMasterStatus = vi.fn();
    const onCompleteNavigate = vi.fn();

    const result = await executeInvitationAcceptance({
      organizationId: "org_revoked",
      slug: "revoked-store",
      acceptStoreInvitation,
      syncMasterStatus,
      onCompleteNavigate,
    });

    expect(result).toEqual({
      ok: false,
      storeActivated: false,
      masterSynced: false,
      stage: "failed",
      error: "This store invitation has been revoked.",
    });
    expect(syncMasterStatus).not.toHaveBeenCalled();
    expect(onCompleteNavigate).not.toHaveBeenCalled();
  });
});
