"use client";

import { ConvexReactClient, useQuery, useMutation, useConvexAuth } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { useAuth, useClerk } from "@clerk/nextjs";
import {
  createContext,
  useCallback,
  useContext,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { api } from "../convex/_generated/api";
import {
  DESIGNATION_META,
  buildEmployeePermissionProfile,
  canAccessRoute,
  getEmployeeLandingPage,
} from "../lib/rbac";
import {
  AcceptanceStage,
  executeInvitationAcceptance,
} from "./lib/invitationAcceptance";
import {
  classifyStoreResolutionError,
  isSuperadminRoute,
  type StoreConnectionFailureMeta,
} from "./lib/storeConnectionState";

export type InitPhase =
  | "loading_identity"
  | "loading_memberships"
  | "selecting_store"
  | "initializing_store"
  | "loading_permissions"
  | "ready"
  | "no_active_memberships"
  | "error";

import {
  AvailableStore,
  StoreResolutionContextValue,
  StoreResolutionContext,
  useStoreResolution,
} from "./context/StoreResolutionContext";

export type { AvailableStore, StoreResolutionContextValue };
export { StoreResolutionContext, useStoreResolution };

export const ConvexProviderAvailableContext = createContext<boolean>(false);

export function useConvexProviderAvailable(): boolean {
  return useContext(ConvexProviderAvailableContext);
}

interface StoreResolutionData {
  organization?: {
    id: string;
    slug: string;
    name: string;
  };
  deploymentUrl?: string;
  user?: {
    role: string;
    status: string;
  };
  availableStores?: AvailableStore[];
}

function StoreSessionGuard({
  children,
  hasResolvedStore,
  isPendingMasterInvite,
}: {
  children: ReactNode;
  hasResolvedStore: boolean;
  isPendingMasterInvite: boolean;
}) {
  const pathname = usePathname();
  const currentPath =
    pathname ||
    (typeof window !== "undefined" ? window.location.pathname : "");

  const isOnboardingRoute =
    currentPath === "/onboarding" || currentPath.startsWith("/onboarding/");

  const isAuthPage =
    currentPath === "/superadmin" ||
    currentPath.startsWith("/superadmin/") ||
    currentPath === "/sign-in" ||
    currentPath.startsWith("/sign-in/") ||
    currentPath === "/sign-up" ||
    currentPath.startsWith("/sign-up/") ||
    currentPath === "/login" ||
    currentPath.startsWith("/login/") ||
    (isOnboardingRoute && !hasResolvedStore && !isPendingMasterInvite);

  if (isAuthPage) {
    return <>{children}</>;
  }

  return <AuthenticatedStoreSessionGuard>{children}</AuthenticatedStoreSessionGuard>;
}

function AuthenticatedStoreSessionGuard({ children }: { children: ReactNode }) {
  const { signOut } = useClerk();
  const router = useRouter();
  const pathname = usePathname();
  const currentPath =
    pathname ||
    (typeof window !== "undefined" ? window.location.pathname : "/");
  const { isAuthenticated, isLoading: isConvexAuthLoading } = useConvexAuth();

  const organizations = useQuery(
    api.organizations.list,
    isAuthenticated ? {} : "skip"
  );
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;
  const currentMembership = useQuery(
    api.organizationUsers.getCurrentMembership,
    activeOrg ? { organizationId: activeOrg._id } : "skip"
  );
  const acceptInvitationMutation = useMutation(api.organizationUsers.acceptInvitation);
  const [isAccepting, setIsAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [acceptanceStage, setAcceptanceStage] = useState<AcceptanceStage>("invitation_verified");
  const [storeActivatedPendingSync, setStoreActivatedPendingSync] = useState(false);

  const [hasTicket, setHasTicket] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined") {
      const search = window.location.search;
      if (search.includes("__clerk_ticket") || search.includes("__clerk_status=sign_in")) {
        setHasTicket(true);
      }
    }
  }, []);

  const isOwner = Boolean(
    activeOrg?.ownerClerkId &&
    currentMembership?.userId &&
    currentMembership.userId === activeOrg.ownerClerkId
  );

  const permissionProfile = useMemo(() => {
    if (!currentMembership) return null;
    return buildEmployeePermissionProfile({
      userType: currentMembership.userType,
      primaryDesignation: (currentMembership as any).primaryDesignation,
      enabledModules: (currentMembership as any).enabledModules,
      userPermission: currentMembership.userPermission,
      isUnrestrictedAdmin: (currentMembership as any).isUnrestrictedAdmin,
      permissionVersion: (currentMembership as any).permissionVersion,
      isOwner,
    });
  }, [currentMembership, isOwner]);

  const landingRoute = useMemo(
    () => getEmployeeLandingPage(permissionProfile),
    [permissionProfile]
  );

  useEffect(() => {
    if (currentPath === "/" && permissionProfile && landingRoute) {
      router.replace(landingRoute);
    }
  }, [currentPath, permissionProfile, landingRoute, router]);

  const isPendingInvitation = !isOwner && Boolean(
    currentMembership && (
      (currentMembership as any).status === "invited" ||
      !(currentMembership as any).status
    )
  );

  const syncedActiveSlugRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      !isPendingInvitation &&
      activeOrg?.slug &&
      currentMembership &&
      ((currentMembership as any).status === "active" || isOwner) &&
      syncedActiveSlugRef.current !== activeOrg.slug
    ) {
      syncedActiveSlugRef.current = activeOrg.slug;
      fetch("/api/staff/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: activeOrg.slug, status: "active" }),
      }).catch(() => {});
    }
  }, [isPendingInvitation, activeOrg?.slug, currentMembership, isOwner]);

  if (
    isConvexAuthLoading ||
    !isAuthenticated ||
    organizations === undefined ||
    (activeOrg && currentMembership === undefined)
  ) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#fdf8f7] text-[#1c1b1b]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#141010] border-t-transparent" />
          <p className="text-sm font-medium text-stone-600">Verifying store access and permissions...</p>
        </div>
      </div>
    );
  }

  if (organizations.length === 0 || currentMembership === null) {
    if (typeof window !== "undefined") {
      const currentPath = window.location.pathname;
      if (currentPath !== "/onboarding" && !currentPath.startsWith("/onboarding/")) {
        window.location.href = "/onboarding";
        return null;
      }
    }

    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-[#fdf8f7] p-6 text-[#1c1b1b]">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-8 shadow-sm text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <svg
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-stone-900">No Store Assigned</h2>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">
            You do not have any assigned store or your access has been revoked. Please contact the store owner.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <button
              onClick={() => signOut({ redirectUrl: "/sign-in" })}
              className="w-full rounded-xl border border-stone-200 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-50 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (currentMembership && currentMembership.status === "inactive") {
    const branchName = activeOrg?.name || "Flagship Main Store";
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-[#fdf8f7] p-6 text-[#1c1b1b]">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-8 shadow-sm text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <svg
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
              />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-stone-900">Account Deactivated</h2>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">
            Your staff account for {branchName} has been deactivated. Please contact your store administrator.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <button
              onClick={() => signOut({ redirectUrl: "/sign-in" })}
              className="w-full rounded-xl border border-stone-200 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-50 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isPendingInvitation || storeActivatedPendingSync) {
    const branchName = activeOrg?.name || "Flagship Main Store";

    const stageLabel =
      acceptanceStage === "activating_employee"
        ? "Activating store membership..."
        : acceptanceStage === "syncing_master_membership"
        ? "Synchronizing central workspace..."
        : acceptanceStage === "initializing_store" || acceptanceStage === "completed"
        ? "Initializing workspace..."
        : "Accept Invitation & Enter Store";

    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-[#fdf8f7] p-6 text-[#1c1b1b]">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-8 shadow-sm text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <svg
              className="h-7 w-7"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
              />
            </svg>
          </div>
          {hasTicket ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 mb-3">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              Invitation Verified
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 mb-3">
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
              Invitation Pending
            </span>
          )}
          <h2 className="text-xl font-bold text-stone-900">
            Welcome to {branchName}
          </h2>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">
            You have been invited to join this store team. Please accept the invitation to access the point-of-sale system and start working.
          </p>

          {acceptError && (
            <div className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700 border border-red-200">
              {acceptError}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              disabled={isAccepting}
              onClick={async () => {
                if (!activeOrg || isAccepting) return;
                setIsAccepting(true);
                setAcceptError(null);
                try {
                  const result = await executeInvitationAcceptance({
                    organizationId: activeOrg._id,
                    slug: activeOrg.slug,
                    alreadyActiveInStore: storeActivatedPendingSync,
                    onStageChange: setAcceptanceStage,
                    acceptStoreInvitation: () =>
                      acceptInvitationMutation({ organizationId: activeOrg._id }),
                    syncMasterStatus: async (slug) => {
                      const statusRes = await fetch("/api/staff/status", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ slug, status: "active" }),
                        signal: AbortSignal.timeout(10000),
                      });
                      const statusData = await statusRes.json().catch(() => ({}));
                      return {
                        ok: statusRes.ok && Boolean(statusData?.success),
                        error: statusData?.error,
                      };
                    },
                    onCompleteNavigate: () => {
                      setStoreActivatedPendingSync(false);
                      if (typeof window !== "undefined") {
                        for (let i = sessionStorage.length - 1; i >= 0; i--) {
                          const key = sessionStorage.key(i);
                          if (key && key.startsWith("prest_session_store_chosen_")) {
                            sessionStorage.removeItem(key);
                          }
                        }
                        window.location.href = "/";
                      }
                    },
                  });

                  if (!result.ok) {
                    if (result.storeActivated && !result.masterSynced) {
                      setStoreActivatedPendingSync(true);
                    }
                    setAcceptError(
                      result.error || "Failed to accept invitation. Please try again."
                    );
                  }
                } finally {
                  setIsAccepting(false);
                }
              }}
              className="w-full inline-flex items-center justify-center rounded-xl bg-stone-900 py-3 text-sm font-semibold text-white shadow hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isAccepting ? stageLabel : acceptError ? "Retry Activation" : "Accept Invitation & Enter Store"}
            </button>
            <button
              type="button"
              onClick={() => signOut({ redirectUrl: "/sign-in" })}
              className="w-full rounded-xl border border-stone-200 bg-white py-2.5 text-xs font-medium text-stone-600 hover:bg-stone-50 transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (currentPath === "/" && permissionProfile) {
    if (landingRoute) {
      return (
        <div className="flex h-screen w-full items-center justify-center bg-[#fdf8f7] text-[#1c1b1b]">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#141010] border-t-transparent" />
            <p className="text-sm font-medium text-stone-600">Opening your workspace...</p>
          </div>
        </div>
      );
    }
  }

  if (permissionProfile && (!canAccessRoute(permissionProfile, currentPath) || (currentPath === "/" && !landingRoute))) {
    const roleLabel = permissionProfile.designation
      ? DESIGNATION_META[permissionProfile.designation]?.label ||
        permissionProfile.designation
      : "Staff";

    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-[#fdf8f7] p-6 text-[#1c1b1b]">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 border border-neutral-200">
            <svg
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" strokeWidth={2} />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-100 text-neutral-700 border border-neutral-200 mb-3 uppercase tracking-wider">
            {roleLabel} • Access Restricted
          </span>
          <h2 className="text-xl font-bold text-neutral-900">
            {landingRoute ? "Access Denied" : "No Workspace Assigned"}
          </h2>
          <p className="mt-2 text-sm text-neutral-600 leading-relaxed">
            {landingRoute ? (
              <>
                You do not have permission to access{" "}
                <span className="font-mono text-xs bg-neutral-100 px-1.5 py-0.5 rounded">
                  {currentPath}
                </span>
                . Contact your store administrator if you need access.
              </>
            ) : (
              "No POS workspace or module has been assigned to your account. Please contact your store administrator."
            )}
          </p>
          <div className="mt-6 flex flex-col gap-2">
            {landingRoute && (
              <button
                type="button"
                onClick={() => router.replace(landingRoute)}
                className="w-full rounded-xl bg-black py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 transition cursor-pointer inline-flex items-center justify-center"
              >
                Go to Permitted Workspace
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut({ redirectUrl: "/sign-in" })}
              className="w-full rounded-xl border border-neutral-200 py-2.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50 transition cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

function StoreSelectorModal({
  stores,
  currentOrgId,
  onSelect,
  isSwitching,
}: {
  stores: AvailableStore[];
  currentOrgId?: string;
  onSelect: (orgId: string) => Promise<void>;
  isSwitching: boolean;
}) {
  const { signOut } = useClerk();

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-[#e7e5e4]">
        <div className="flex items-center justify-between border-b border-[#e7e5e4] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#f1edec] border border-[#e7e5e4] flex items-center justify-center font-serif font-bold text-lg text-[#141010] shrink-0">
              P
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#141010] tracking-tight">Select Your Store</h2>
              <p className="text-xs text-[#78716c]">Choose which restaurant you want to access</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOut({ redirectUrl: "/sign-in" })}
            className="text-xs font-medium text-[#78716c] hover:text-[#141010] px-2.5 py-1.5 rounded-lg hover:bg-[#f1edec] transition-colors cursor-pointer"
          >
            Sign Out
          </button>
        </div>

        <div className="mt-5 space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {stores.map((store) => {
            const isCurrent = store.id === currentOrgId;
            return (
              <button
                key={store.id}
                type="button"
                disabled={isSwitching}
                onClick={() => onSelect(store.id)}
                className={`w-full flex items-center justify-between p-4 rounded-xl border transition-all text-left cursor-pointer group ${
                  isCurrent
                    ? "border-2 border-[#141010] bg-[#faf9f8] shadow-xs"
                    : "border-[#e7e5e4] bg-white hover:border-[#141010] hover:bg-[#faf9f8]"
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {store.logoUrl ? (
                    <img
                      src={store.logoUrl}
                      alt={store.name}
                      className="w-9 h-9 rounded-full object-cover shrink-0 border border-[#e7e5e4]"
                    />
                  ) : (
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-serif font-bold text-sm shrink-0 border ${
                        isCurrent
                          ? "bg-[#141010] text-white border-[#141010]"
                          : "bg-[#f1edec] text-[#141010] border-[#e7e5e4] group-hover:bg-[#e7e5e4]"
                      }`}
                    >
                      {store.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold text-sm text-[#141010] truncate">
                      {store.name}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#78716c]">
                      <span className="capitalize">
                        Designation: <strong className="font-medium text-[#141010]">{store.role}</strong>
                      </span>
                      <span className="text-[#d6d3d1]">•</span>
                      <span className="capitalize">
                        Status: <strong className="font-medium text-emerald-700">{store.status || "Active"}</strong>
                      </span>
                    </div>
                    {store.location && (
                      <span className="text-[11px] text-[#78716c] truncate mt-0.5">
                        {store.location}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isCurrent && (
                    <span className="text-[10px] font-semibold tracking-wide uppercase text-white bg-[#141010] px-2.5 py-0.5 rounded-full">
                      Current
                    </span>
                  )}
                  <span
                    className={`text-xs font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform ${
                      isCurrent
                        ? "text-[#141010]"
                        : "text-[#78716c] group-hover:text-[#141010]"
                    }`}
                  >
                    {isSwitching ? "Opening..." : "Enter →"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-center text-xs text-[#a8a29e]">
          You can also switch restaurants at any time from the top header bar inside the POS.
        </p>
      </div>
    </div>
  );
}

function DynamicConvexProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const { signOut } = useClerk();
  const lastResolvedUserIdRef = useRef<string | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const [storeSelectionPrompt, setStoreSelectionPrompt] = useState(false);

  const [resolutionState, setResolutionState] = useState<{
    loading: boolean;
    error: string | null;
    errorCode: string | null;
    errorMeta?: StoreConnectionFailureMeta | null;
    noStoreAssigned?: boolean;
    data: StoreResolutionData | null;
  }>({
    loading: true,
    error: null,
    errorCode: null,
    noStoreAssigned: false,
    data: null,
  });

  const switchStore = useCallback(
    async (orgId: string) => {
      if (typeof window !== "undefined" && userId) {
        sessionStorage.setItem(`prest_session_store_chosen_${userId}`, orgId);
        localStorage.setItem(`prest_active_store_${userId}`, orgId);
      }
      setIsSwitching(true);
      setResolutionState((prev) => ({ ...prev, loading: true, error: null }));
      try {
        const res = await fetch(
          `/api/auth/resolve-store?organizationId=${encodeURIComponent(orgId)}`,
          {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
            },
            signal: AbortSignal.timeout(12000),
            cache: "no-store",
          }
        );
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success && data.deploymentUrl) {
          lastResolvedUserIdRef.current = userId ?? null;
          setResolutionState({
            loading: false,
            error: null,
            errorCode: null,
            data: {
              organization: data.organization,
              deploymentUrl: data.deploymentUrl,
              user: data.user,
              availableStores: data.availableStores || [],
            },
          });
          setStoreSelectionPrompt(false);
          if (typeof window !== "undefined") {
            window.location.href = "/";
          }
        } else {
          setResolutionState((prev) => ({
            ...prev,
            loading: false,
            error: data.error || "Failed to switch store.",
            errorCode: data.code || "SWITCH_FAILED",
          }));
        }
      } catch (err: any) {
        const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
        setResolutionState((prev) => ({
          ...prev,
          loading: false,
          error: isTimeout
            ? "Switching store timed out. Please try again."
            : err?.message || "Failed to switch store.",
          errorCode: isTimeout ? "GATEWAY_TIMEOUT" : "NETWORK_ERROR",
        }));
      } finally {
        setIsSwitching(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    let isCancelled = false;

    async function resolveStoreDeployment() {
      if (!isLoaded) return;

      console.info("[StoreInit] Clerk auth ready", {
        isLoaded,
        isSignedIn,
        hasUserId: Boolean(userId),
      });

      if (!isSignedIn || !userId) {
        lastResolvedUserIdRef.current = null;
        if (typeof window !== "undefined") {
          for (let i = sessionStorage.length - 1; i >= 0; i--) {
            const key = sessionStorage.key(i);
            if (key && key.startsWith("prest_session_store_chosen_")) {
              sessionStorage.removeItem(key);
            }
          }
        }
        setResolutionState({
          loading: false,
          error: null,
          errorCode: null,
          noStoreAssigned: false,
          data: null,
        });
        return;
      }

      const currentPathForEffect =
        pathname ||
        (typeof window !== "undefined" ? window.location.pathname : "");
      if (isSuperadminRoute(currentPathForEffect)) {
        setResolutionState({
          loading: false,
          error: null,
          errorCode: null,
          errorMeta: null,
          data: null,
        });
        return;
      }

      // If store is already resolved for this user, do not re-fetch and unmount on every internal route navigation
      if (resolutionState.data?.deploymentUrl && lastResolvedUserIdRef.current === userId) {
        return;
      }

      setResolutionState((prev) => ({ ...prev, loading: true, error: null }));

      try {
        if (typeof window !== "undefined") {
          localStorage.removeItem("prest_active_store_org_id");
        }

        const userKey = `prest_active_store_${userId}`;
        const sessionKey = `prest_session_store_chosen_${userId}`;
        const sessionChosenOrgId =
          typeof window !== "undefined" ? sessionStorage.getItem(sessionKey) : null;

        const currentSearch = typeof window !== "undefined" ? window.location.search : "";
        const searchParams = new URLSearchParams(currentSearch);
        const rawUrlTarget =
          searchParams.get("organizationId") ||
          searchParams.get("orgId") ||
          searchParams.get("slug") ||
          searchParams.get("store");

        // If the URL has an explicit target (?slug=... or ?organizationId=...), prioritize it!
        // Otherwise, if the user already chose a store during this active browser session, use that.
        // If neither, do NOT auto-inject storedOrgId into the request so that Master returns all available stores
        // and we can prompt the user to choose their store!
        if (sessionChosenOrgId && !rawUrlTarget) {
          searchParams.set("organizationId", sessionChosenOrgId);
        }

        const search = searchParams.toString() ? `?${searchParams.toString()}` : "";

        const res = await fetch(`/api/auth/resolve-store${search}`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
          signal: AbortSignal.timeout(12000),
          cache: "no-store",
        });

        const data = await res.json().catch(() => ({}));

        if (isCancelled) return;

        if (!res.ok || !data.success || !data.deploymentUrl) {
          const isStoreNotAssigned =
            data.code === "STORE_NOT_ASSIGNED" || res.status === 404;
          const currentPath =
            pathname ||
            (typeof window !== "undefined" ? window.location.pathname : "");
          const isOnboarding =
            currentPath === "/onboarding" || currentPath.startsWith("/onboarding/");

          // If the store is not assigned for this user, automatically redirect them to /onboarding
          // so they can set up and provision their restaurant!
          if (isStoreNotAssigned) {
            lastResolvedUserIdRef.current = userId ?? null;
            console.info("[StoreInit] NO_STORE_ASSIGNED classified", {
              httpStatus: res.status,
              isOnboarding,
              noStoreAssigned: true,
            });
            if (!isOnboarding && typeof window !== "undefined") {
              window.location.href = "/onboarding";
              return;
            }

            setResolutionState({
              loading: false,
              error: null,
              errorCode: "STORE_NOT_ASSIGNED",
              errorMeta: null,
              noStoreAssigned: true,
              data: null,
            });
            return;
          }

          const classified = classifyStoreResolutionError(res.status, data);
          setResolutionState({
            loading: false,
            error: classified.errorMessage,
            errorCode: classified.errorCode,
            errorMeta: classified.meta,
            noStoreAssigned: false,
            data: null,
          });
          return;
        }

        lastResolvedUserIdRef.current = userId ?? null;
        const availableStores: AvailableStore[] = data.availableStores || [];
        const activeAvailableStores = availableStores.filter(
          (s) => s.status === "active"
        );

        // If user belongs to multiple active stores, and did NOT arrive with an explicit link (?slug or ?orgId),
        // and hasn't chosen a store in this session -> prompt them to choose!
        if (activeAvailableStores.length > 1 && !rawUrlTarget && !sessionChosenOrgId) {
          setStoreSelectionPrompt(true);
        } else {
          setStoreSelectionPrompt(false);
          if (
            data.organization?.id &&
            data.user?.status !== "invited" &&
            typeof window !== "undefined"
          ) {
            sessionStorage.setItem(sessionKey, data.organization.id);
            localStorage.setItem(userKey, data.organization.id);
          }
        }

        setResolutionState({
          loading: false,
          error: null,
          errorCode: null,
          data: {
            organization: data.organization,
            deploymentUrl: data.deploymentUrl,
            user: data.user,
            availableStores,
          },
        });
      } catch (err: any) {
        if (isCancelled) return;
        const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
        setResolutionState({
          loading: false,
          error: isTimeout
            ? "Connecting to store database timed out. Please click Retry Connection."
            : "Unable to reach store resolution service. Check your connection.",
          errorCode: isTimeout ? "GATEWAY_TIMEOUT" : "NETWORK_ERROR",
          data: null,
        });
      }
    }

    resolveStoreDeployment();

    return () => {
      isCancelled = true;
    };
  }, [isLoaded, isSignedIn, userId]);

  const resolvedUrl = resolutionState.data?.deploymentUrl;
  const staticFallbackUrl = process.env.NEXT_PUBLIC_CONVEX_URL || null;

  // Use resolved child deployment URL (or explicit env NEXT_PUBLIC_CONVEX_URL for local/onboarding)
  const activeConvexUrl =
    resolvedUrl || staticFallbackUrl;

  const convex = useMemo(() => {
    if (!activeConvexUrl) return null;
    return new ConvexReactClient(activeConvexUrl, {
      logger: {
        logVerbose: (...args: any[]) => console.debug(...args),
        log: (...args: any[]) => console.log(...args),
        warn: (...args: any[]) => console.warn(...args),
        error: (...args: any[]) => {
          // If it's an application-level business logic ConvexError (e.g. out of stock, validation failure),
          // log as console.warn so Next.js Turbopack dev overlay does not pop up a full-screen modal,
          // while still remaining visible in developer console.
          const isAppError = args.some(
            (a) =>
              typeof a === "string" &&
              (a.includes("ConvexError") ||
                a.includes("Server Error\nUncaught ConvexError") ||
                a.includes("Uncaught ConvexError"))
          );
          if (isAppError) {
            console.warn(...args);
          } else {
            console.error(...args);
          }
        },
      },
    });
  }, [activeConvexUrl]);

  const isPublicAuthPage =
    pathname === "/superadmin" ||
    pathname?.startsWith("/superadmin/") ||
    pathname === "/sign-in" ||
    pathname?.startsWith("/sign-in/") ||
    pathname === "/sign-up" ||
    pathname?.startsWith("/sign-up/") ||
    pathname === "/login" ||
    pathname?.startsWith("/login/");

  if (!isLoaded) {
    if (isPublicAuthPage) {
      if (convex) {
        return (
          <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
            <ConvexProviderAvailableContext.Provider value={true}>
              {children}
            </ConvexProviderAvailableContext.Provider>
          </ConvexProviderWithClerk>
        );
      }
      return <>{children}</>;
    }
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#fdf8f7] text-[#1c1b1b]">
        <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#141010] border-t-transparent" />
          <p className="text-sm font-medium text-stone-600">Initializing POS session...</p>
        </div>
      </div>
    );
  }

  if (!isSignedIn) {
    if (convex) {
      return (
        <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
          <ConvexProviderAvailableContext.Provider value={true}>
            {children}
          </ConvexProviderAvailableContext.Provider>
        </ConvexProviderWithClerk>
      );
    }
    return <>{children}</>;
  }

  const currentPath =
    pathname ||
    (typeof window !== "undefined" ? window.location.pathname : "");
  const isOnboardingPage =
    currentPath === "/onboarding" || currentPath.startsWith("/onboarding/");
  const isSuperadminPage = isSuperadminRoute(currentPath);

  if (isSuperadminPage) {
    if (convex) {
      return (
        <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
          <ConvexProviderAvailableContext.Provider value={true}>
            {children}
          </ConvexProviderAvailableContext.Provider>
        </ConvexProviderWithClerk>
      );
    }
    return <>{children}</>;
  }

  if (resolutionState.loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#fdf8f7] text-[#1c1b1b]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#141010] border-t-transparent" />
          <p className="text-sm font-medium text-stone-700">Connecting to store database...</p>
        </div>
      </div>
    );
  }

  if (
    resolutionState.error &&
    !(isOnboardingPage && resolutionState.errorCode === "STORE_NOT_ASSIGNED")
  ) {
    if (resolutionState.errorCode === "STORE_NOT_ASSIGNED" && !isOnboardingPage && typeof window !== "undefined") {
      window.location.href = "/onboarding";
      return null;
    }

    const isUnassigned = resolutionState.errorCode === "STORE_NOT_ASSIGNED";
    const isFailed = resolutionState.errorCode === "DEPLOYMENT_FAILED";
    const isDeploying = resolutionState.errorCode === "DEPLOYMENT_DEPLOYING";
    const isProvisioning = resolutionState.errorCode === "DEPLOYMENT_PROVISIONING";
    const isNotConfigured = resolutionState.errorCode === "DEPLOYMENT_NOT_CONFIGURED";
    const meta = resolutionState.errorMeta;

    const heading = isUnassigned
      ? "No Store Assigned"
      : isFailed
      ? "Store Deployment Failed"
      : isDeploying
      ? "Deployment In Progress"
      : isProvisioning
      ? "Provisioning Store Database"
      : isNotConfigured
      ? "Store Environment Not Configured"
      : "Store Connection Error";

    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-[#fdf8f7] p-6 text-[#1c1b1b]">
        <div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-8 shadow-sm text-center">
          <div
            className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full ${
              isDeploying || isProvisioning
                ? "bg-amber-50 text-amber-600"
                : "bg-red-50 text-red-600"
            }`}
          >
            <svg
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-stone-900">{heading}</h2>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">
            {resolutionState.error}
          </p>
          {meta && (isFailed || isDeploying || isProvisioning || isNotConfigured) && (
            <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-left text-xs text-stone-700 space-y-1">
              {meta.storeName && (
                <div>
                  <span className="font-medium text-stone-500">Store:</span>{" "}
                  <span>{meta.storeName}</span>
                  {meta.storeSlug ? ` (${meta.storeSlug})` : ""}
                </div>
              )}
              {meta.environment && (
                <div>
                  <span className="font-medium text-stone-500">Environment:</span>{" "}
                  <span className="uppercase">{meta.environment}</span>
                </div>
              )}
              {meta.releaseTag && (
                <div>
                  <span className="font-medium text-stone-500">Release:</span>{" "}
                  <code>{meta.releaseTag}</code>
                </div>
              )}
              {meta.failedStage && (
                <div>
                  <span className="font-medium text-stone-500">Failed Stage:</span>{" "}
                  <code>{meta.failedStage}</code>
                </div>
              )}
              {meta.failedAt && (
                <div>
                  <span className="font-medium text-stone-500">Failed At:</span>{" "}
                  <span>{new Date(meta.failedAt).toLocaleString()}</span>
                </div>
              )}
              {meta.workflowRunUrl && (
                <div>
                  <a
                    href={meta.workflowRunUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-stone-900 underline"
                  >
                    View GitHub Actions Run →
                  </a>
                </div>
              )}
            </div>
          )}
          <div className="mt-6 flex flex-col gap-2">
            {(isFailed || isNotConfigured) && (
              <a
                href="/superadmin/deployments"
                className="w-full rounded-xl bg-stone-900 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 shadow text-center"
              >
                Open Superadmin Deployment Manager
              </a>
            )}
            {!isUnassigned && !isFailed && (
              <button
                type="button"
                onClick={() => {
                  lastResolvedUserIdRef.current = null;
                  window.location.reload();
                }}
                className="w-full rounded-xl bg-stone-900 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 cursor-pointer shadow"
              >
                Retry Connection
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut({ redirectUrl: "/sign-in" })}
              className="w-full rounded-xl border border-stone-200 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-50 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeSelectableStores = (resolutionState.data?.availableStores || []).filter(
    (s) => s.status === "active"
  );

  const initPhase: InitPhase = !isLoaded
    ? "loading_identity"
    : isSwitching
    ? "initializing_store"
    : resolutionState.loading
    ? "loading_memberships"
    : resolutionState.noStoreAssigned || resolutionState.errorCode === "STORE_NOT_ASSIGNED"
    ? "no_active_memberships"
    : resolutionState.error
    ? "error"
    : storeSelectionPrompt && activeSelectableStores.length > 1
    ? "selecting_store"
    : !convex
    ? "initializing_store"
    : "ready";

  if (isSwitching) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#fdf8f7] text-[#1c1b1b]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#141010] border-t-transparent" />
          <p className="text-sm font-medium text-stone-700">Switching restaurant workspace...</p>
        </div>
      </div>
    );
  }

  // CRITICAL: Block ALL store-specific routes (including /onboarding and /dashboard)
  // until the employee selects a store when multiple active memberships exist.
  if (storeSelectionPrompt && activeSelectableStores.length > 1) {
    return (
      <StoreResolutionContext.Provider
        value={{
          activeOrganization: resolutionState.data?.organization || null,
          availableStores: resolutionState.data?.availableStores || [],
          switchStore,
          openStoreSelector: () => setStoreSelectionPrompt(true),
          isSwitching,
          initPhase,
        }}
      >
        <StoreSelectorModal
          stores={activeSelectableStores}
          currentOrgId={resolutionState.data?.organization?.id}
          onSelect={async (orgId) => {
            if (typeof window !== "undefined" && userId) {
              sessionStorage.setItem(`prest_session_store_chosen_${userId}`, orgId);
              localStorage.setItem(`prest_active_store_${userId}`, orgId);
            }
            setStoreSelectionPrompt(false);
            if (resolutionState.data?.organization?.id === orgId) {
              if (typeof window !== "undefined") {
                window.location.href = "/";
              }
            } else {
              await switchStore(orgId);
            }
          }}
          isSwitching={isSwitching}
        />
      </StoreResolutionContext.Provider>
    );
  }

  if (
    isOnboardingPage &&
    (resolutionState.noStoreAssigned || resolutionState.errorCode === "STORE_NOT_ASSIGNED") &&
    !convex
  ) {
    console.info("[StoreInit] NO_STORE_ASSIGNED on onboarding; rendering without child Convex client", {
      initPhase,
      isOnboardingPage,
      hasConvexClient: false,
    });
    return (
      <StoreResolutionContext.Provider
        value={{
          activeOrganization: null,
          availableStores: [],
          switchStore,
          openStoreSelector: () => setStoreSelectionPrompt(true),
          isSwitching,
          initPhase: "no_active_memberships",
        }}
      >
        {children}
      </StoreResolutionContext.Provider>
    );
  }

  if (!convex) {
    console.info("[StoreInit] Waiting for child Convex client", {
      initPhase,
      isOnboardingPage,
      errorCode: resolutionState.errorCode,
      hasConvexClient: false,
    });
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#fdf8f7] text-[#1c1b1b]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#141010] border-t-transparent" />
          <p className="text-sm font-medium text-stone-600">Initializing store database...</p>
        </div>
      </div>
    );
  }

  return (
    <StoreResolutionContext.Provider
      value={{
        activeOrganization: resolutionState.data?.organization || null,
        availableStores: resolutionState.data?.availableStores || [],
        switchStore,
        openStoreSelector: () => setStoreSelectionPrompt(true),
        isSwitching,
        initPhase,
      }}
    >
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <ConvexProviderAvailableContext.Provider value={true}>
          <StoreSessionGuard
            hasResolvedStore={Boolean(resolutionState.data?.organization)}
            isPendingMasterInvite={resolutionState.data?.user?.status === "invited"}
          >
            {children}
          </StoreSessionGuard>
        </ConvexProviderAvailableContext.Provider>
      </ConvexProviderWithClerk>
    </StoreResolutionContext.Provider>
  );
}

export default function ConvexClientProvider({
  children,
}: {
  children: ReactNode;
}) {
  return <DynamicConvexProvider>{children}</DynamicConvexProvider>;
}
