"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import type { SuperadminStoreSummary } from "@/app/api/superadmin/deployments/stores/route";
import type { GitHubReleaseItem } from "@/app/api/superadmin/deployments/releases/route";
import type { GitHubWorkflowRunItem } from "@/app/api/superadmin/deployments/runs/route";

interface OverviewMetrics {
  totalStores: number;
  withDevDeployment: number;
  withProdDeployment: number;
  successfulLatest: number;
  failedLatest: number;
  inProgress: number;
}

interface PermissionsState {
  canDeployDev: boolean;
  canDeployProd: boolean;
  userEmail: string | null;
}

type StoreFilter =
  | "all"
  | "dev_active"
  | "prod_active"
  | "failed"
  | "missing_metadata";

function formatTimestamp(ms?: number | string | null): string {
  if (!ms) return "—";
  const d = typeof ms === "number" ? new Date(ms) : new Date(ms);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}

function StatusBadge({ status }: { status?: string }) {
  const s = (status || "not_configured").toLowerCase();
  const styles: Record<string, string> = {
    active: "bg-emerald-50 text-emerald-700 border-emerald-200",
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
    deploying: "bg-amber-50 text-amber-700 border-amber-200",
    in_progress: "bg-amber-50 text-amber-700 border-amber-200",
    queued: "bg-sky-50 text-sky-700 border-sky-200",
    provisioning: "bg-sky-50 text-sky-700 border-sky-200",
    failed: "bg-rose-50 text-rose-700 border-rose-200",
    partially_deployed: "bg-amber-50 text-amber-800 border-amber-300",
    cancelled: "bg-stone-100 text-stone-600 border-stone-200",
    reconciliation_needed: "bg-orange-50 text-orange-700 border-orange-200",
    not_configured: "bg-stone-100 text-stone-500 border-stone-200",
    unconfigured: "bg-stone-100 text-stone-500 border-stone-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
        styles[s] || styles.not_configured
      }`}
    >
      {s.replaceAll("_", " ")}
    </span>
  );
}

function resolveDisplayEnvStatus(
  store: SuperadminStoreSummary,
  env: "dev" | "prod",
  runs: GitHubWorkflowRunItem[]
): string {
  const raw = env === "prod" ? store.prodStatus : store.devStatus;
  const deploymentCompleted =
    env === "prod" ? store.prodDeploymentCompleted : store.devDeploymentCompleted;
  if (!raw) return "not_configured";
  if (raw === "failed" && deploymentCompleted) {
    return "partially_deployed";
  }
  if (raw === "deploying" && runs.length > 0) {
    const targetPrefix = `deploy ${store.slug.toLowerCase()} (${env})`;
    const hasActiveRun = runs.some(
      (r) =>
        (r.displayStatus === "in_progress" || r.displayStatus === "queued") &&
        r.displayTitle.toLowerCase().includes(targetPrefix)
    );
    if (!hasActiveRun) {
      return "reconciliation_needed";
    }
  }
  return raw;
}

export default function SuperadminDeploymentsClient() {
  const [stores, setStores] = useState<SuperadminStoreSummary[]>([]);
  const [overview, setOverview] = useState<OverviewMetrics | null>(null);
  const [permissions, setPermissions] = useState<PermissionsState | null>(null);
  const [releases, setReleases] = useState<GitHubReleaseItem[]>([]);
  const [runs, setRuns] = useState<GitHubWorkflowRunItem[]>([]);

  const [loadingRegistry, setLoadingRegistry] = useState(true);
  const [loadingReleases, setLoadingReleases] = useState(true);
  const [loadingRuns, setLoadingRuns] = useState(true);

  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [releasesError, setReleasesError] = useState<string | null>(null);
  const [runsError, setRunsError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<StoreFilter>("all");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  // Deployment initiation state
  const [targetEnv, setTargetEnv] = useState<"dev" | "prod">("dev");
  const [selectedTag, setSelectedTag] = useState<string>("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [prodConfirmInput, setProdConfirmInput] = useState("");
  const [dispatching, setDispatching] = useState(false);
  const [dispatchBanner, setDispatchBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const loadRegistry = useCallback(async () => {
    setLoadingRegistry(true);
    setRegistryError(null);
    try {
      const res = await fetch("/api/superadmin/deployments/stores", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403 || res.status === 500) {
        setAccessDenied(data.error || "Access denied.");
        return;
      }
      if (!res.ok) {
        setRegistryError(data.error || "Unable to load store registry.");
        return;
      }
      setAccessDenied(null);
      setStores(data.stores || []);
      setOverview(data.overview || null);
      setPermissions(data.permissions || null);
      setSelectedSlug((prev) => prev || data.stores?.[0]?.slug || null);
    } catch {
      setRegistryError("Network error while contacting store registry.");
    } finally {
      setLoadingRegistry(false);
    }
  }, []);

  const loadReleases = useCallback(async () => {
    setLoadingReleases(true);
    setReleasesError(null);
    try {
      const res = await fetch("/api/superadmin/deployments/releases", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) return;
      if (!res.ok) {
        setReleasesError(data.error || "Unable to load GitHub Releases.");
        return;
      }
      const list: GitHubReleaseItem[] = data.releases || [];
      setReleases(list);
      setSelectedTag((prev) => prev || list.find((r) => r.verified)?.tagName || "");
    } catch {
      setReleasesError("Network error while fetching GitHub Releases.");
    } finally {
      setLoadingReleases(false);
    }
  }, []);

  const loadRuns = useCallback(async () => {
    setLoadingRuns(true);
    setRunsError(null);
    try {
      const res = await fetch("/api/superadmin/deployments/runs", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) return;
      if (!res.ok) {
        setRunsError(data.error || "Unable to load GitHub Actions runs.");
        return;
      }
      setRuns(data.runs || []);
    } catch {
      setRunsError("Network error while fetching GitHub Actions runs.");
    } finally {
      setLoadingRuns(false);
    }
  }, []);

  useEffect(() => {
    loadRegistry();
    loadReleases();
    loadRuns();
  }, [loadRegistry, loadReleases, loadRuns]);

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stores.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !s.slug.toLowerCase().includes(q)) {
        return false;
      }
      if (activeFilter === "dev_active") return s.devStatus === "active";
      if (activeFilter === "prod_active") return s.prodStatus === "active";
      if (activeFilter === "failed") return s.devStatus === "failed" || s.prodStatus === "failed";
      if (activeFilter === "missing_metadata") {
        return !s.projectId || !s.devDeploymentId || !s.prodDeploymentId;
      }
      return true;
    });
  }, [stores, searchQuery, activeFilter]);

  const selectedStore = useMemo(
    () => stores.find((s) => s.slug === selectedSlug) || null,
    [stores, selectedSlug]
  );

  const selectedRelease = useMemo(
    () => releases.find((r) => r.tagName === selectedTag) || null,
    [releases, selectedTag]
  );

  const targetDeploymentId =
    targetEnv === "prod" ? selectedStore?.prodDeploymentId : selectedStore?.devDeploymentId;
  const targetDeploymentUrl =
    targetEnv === "prod" ? selectedStore?.prodDeploymentUrl : selectedStore?.devDeploymentUrl;

  const canOpenConfirm = Boolean(
    selectedStore &&
      targetDeploymentId &&
      targetDeploymentUrl &&
      selectedRelease?.verified &&
      selectedRelease?.commitSha &&
      (targetEnv === "dev" || permissions?.canDeployProd)
  );

  const handleOpenConfirm = (envOverride?: "dev" | "prod", tagOverride?: string) => {
    if (envOverride) setTargetEnv(envOverride);
    if (tagOverride) setSelectedTag(tagOverride);
    setProdConfirmInput("");
    setDispatchBanner(null);
    setConfirmOpen(true);
  };

  const handleConfirmDispatch = async () => {
    if (!selectedStore || !selectedRelease?.commitSha) return;
    setDispatching(true);
    setDispatchBanner(null);
    try {
      const res = await fetch("/api/superadmin/deployments/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeSlug: selectedStore.slug,
          environment: targetEnv,
          releaseTag: selectedRelease.tagName,
          commitSha: selectedRelease.commitSha,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDispatchBanner({
          type: "error",
          message: data.error || `Dispatch failed (HTTP ${res.status}).`,
        });
        setConfirmOpen(false);
        return;
      }
      setConfirmOpen(false);
      setDispatchBanner({
        type: "success",
        message: `Queued ${targetEnv.toUpperCase()} deployment for "${selectedStore.slug}" at ${selectedRelease.tagName} (${selectedRelease.commitSha.slice(0, 8)}).`,
      });
      loadRuns();
      loadRegistry();
    } catch {
      setDispatchBanner({
        type: "error",
        message: "Network error while dispatching deployment.",
      });
      setConfirmOpen(false);
    } finally {
      setDispatching(false);
    }
  };

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-[#fdf8f7] text-[#1c1b1b] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-stone-200 bg-white p-8 shadow-sm text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 font-semibold">
            403
          </div>
          <h1 className="text-xl font-semibold text-[#141010]">Superadmin Access Required</h1>
          <p className="text-sm text-stone-600">{accessDenied}</p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Link
              href="/dashboard"
              className="rounded-lg bg-[#141010] px-4 py-2 text-sm font-medium text-white hover:bg-stone-800"
            >
              Return to POS
            </Link>
            <UserButton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdf8f7] text-[#1c1b1b]">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              ← POS
            </Link>
            <div>
              <h1 className="text-base sm:text-lg font-semibold text-[#141010]">
                Superadmin Deployment Manager
              </h1>
              <p className="text-xs text-stone-500">
                Centralized child-store backend releases (Dev &amp; Production isolated)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                loadRegistry();
                loadReleases();
                loadRuns();
              }}
              className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              Refresh All
            </button>
            <UserButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {dispatchBanner && (
          <div
            role="alert"
            className={`rounded-xl border px-4 py-3 text-sm ${
              dispatchBanner.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {dispatchBanner.message}
          </div>
        )}

        {registryError && (
          <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <span>Registry unavailable: {registryError}</span>
            <button
              type="button"
              onClick={loadRegistry}
              className="rounded-md border border-rose-300 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
            >
              Retry
            </button>
          </div>
        )}

        {/* A. Overview Metrics */}
        <section aria-label="Deployment Overview" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Total Stores", value: overview?.totalStores },
            { label: "With Dev", value: overview?.withDevDeployment },
            { label: "With Prod", value: overview?.withProdDeployment },
            { label: "Latest Active", value: overview?.successfulLatest },
            { label: "Latest Failed", value: overview?.failedLatest },
            { label: "In Progress", value: overview?.inProgress },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs"
            >
              <p className="text-xs font-medium text-stone-500">{card.label}</p>
              <p className="mt-1 text-2xl font-semibold text-[#141010]">
                {loadingRegistry ? "…" : card.value ?? 0}
              </p>
            </div>
          ))}
        </section>

        {/* Main 2-column layout: Store Table + Details/Deploy Panel */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* B. Store Deployment Table */}
          <section className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-sm font-semibold text-[#141010]">Child Stores</h2>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by store name or slug..."
                className="w-full sm:w-64 rounded-lg border border-stone-200 px-3 py-1.5 text-sm focus:border-[#141010] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", "All Stores"],
                  ["dev_active", "Dev Active"],
                  ["prod_active", "Prod Active"],
                  ["failed", "Failed"],
                  ["missing_metadata", "Missing Metadata"],
                ] as Array<[StoreFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveFilter(key)}
                  className={`rounded-full px-3 py-1 text-xs font-medium border ${
                    activeFilter === key
                      ? "bg-[#141010] text-white border-[#141010]"
                      : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 text-stone-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Store</th>
                    <th className="py-2 px-2 font-medium">Dev</th>
                    <th className="py-2 px-2 font-medium">Prod</th>
                    <th className="py-2 pl-2 font-medium">Last Deploy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {loadingRegistry ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-stone-500">
                        Loading store registry...
                      </td>
                    </tr>
                  ) : filteredStores.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-stone-500">
                        No matching stores found.
                      </td>
                    </tr>
                  ) : (
                    filteredStores.map((store) => {
                      const isSelected = store.slug === selectedSlug;
                      const latestTs = Math.max(
                        store.devLastDeployedAt || 0,
                        store.prodLastDeployedAt || 0
                      );
                      return (
                        <tr
                          key={store._id}
                          onClick={() => setSelectedSlug(store.slug)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? "bg-stone-100" : "hover:bg-stone-50"
                          }`}
                        >
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-[#141010]">{store.name}</div>
                            <div className="text-[11px] text-stone-500">{store.slug}</div>
                          </td>
                          <td className="py-2.5 px-2 space-y-1">
                            <StatusBadge status={store.devStatus} />
                            <div className="text-[11px] text-stone-500">
                              {store.devReleaseTag || "—"}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 space-y-1">
                            <StatusBadge status={store.prodStatus} />
                            <div className="text-[11px] text-stone-500">
                              {store.prodReleaseTag || "—"}
                            </div>
                          </td>
                          <td className="py-2.5 pl-2 text-[11px] text-stone-500">
                            {latestTs ? formatTimestamp(latestTs) : "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* C, D, E. Store Details & Deployment Trigger */}
          <section className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
              {!selectedStore ? (
                <p className="text-sm text-stone-500">Select a store to view deployment details.</p>
              ) : (
                <>
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-[#141010]">
                        {selectedStore.name}
                      </h2>
                      <p className="text-xs text-stone-500">
                        Slug: <code>{selectedStore.slug}</code> · Project:{" "}
                        <code>{selectedStore.projectId || "Missing"}</code>
                      </p>
                    </div>
                    <StatusBadge status={selectedStore.status} />
                  </div>

                  {/* Separated Dev & Prod cards */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Development Card */}
                    <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#141010]">Development</span>
                        <StatusBadge status={resolveDisplayEnvStatus(selectedStore, "dev", runs)} />
                      </div>
                      {selectedStore.devDeploymentId ? (
                        <>
                          <div className="text-stone-600 break-all">
                            ID: <code>{selectedStore.devDeploymentId}</code>
                          </div>
                          <div className="text-stone-600 break-all">
                            URL: <code>{selectedStore.devDeploymentUrl}</code>
                          </div>
                          <div className="text-stone-600">
                            Release: <strong>{selectedStore.devReleaseTag || "—"}</strong>
                          </div>
                          <div className="text-stone-600">
                            SHA: <code>{selectedStore.devCommitSha?.slice(0, 10) || "—"}</code>
                          </div>
                          <div className="text-stone-500">
                            Deployed: {formatTimestamp(selectedStore.devLastDeployedAt)}
                          </div>
                          {selectedStore.devErrorMessage && (
                            <div className="rounded bg-rose-50 p-2 text-[11px] text-rose-800 space-y-0.5">
                              <div className="font-semibold">
                                Overall status:{" "}
                                {selectedStore.devDeploymentCompleted
                                  ? "Failed / Partially deployed"
                                  : "Failed"}
                              </div>
                              {selectedStore.devDeploymentCompleted !== undefined && (
                                <div>
                                  Code deployment:{" "}
                                  <strong>
                                    {selectedStore.devDeploymentCompleted
                                      ? "Successful"
                                      : "Not completed"}
                                  </strong>
                                </div>
                              )}
                              {selectedStore.devFailedStage === "migrations" && (
                                <div>
                                  Migration execution: <strong>Failed</strong>
                                </div>
                              )}
                              {selectedStore.devFailedStage && (
                                <div>
                                  Failed stage: <code>{selectedStore.devFailedStage}</code>
                                </div>
                              )}
                              <div>Failure message: {selectedStore.devErrorMessage}</div>
                              {selectedStore.devFailedAt && (
                                <div className="text-rose-600">
                                  Failed: {formatTimestamp(selectedStore.devFailedAt)}
                                </div>
                              )}
                            </div>
                          )}
                          {selectedStore.devWorkflowRunUrl && (
                            <div>
                              <a
                                href={selectedStore.devWorkflowRunUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] font-medium text-stone-700 underline hover:text-stone-900"
                              >
                                View GitHub Actions Run →
                              </a>
                            </div>
                          )}
                          {selectedStore.devReleaseTag && (
                            <button
                              type="button"
                              onClick={() => handleOpenConfirm("dev", selectedStore.devReleaseTag)}
                              className="mt-1 w-full rounded-md border border-stone-300 bg-white py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                            >
                              {selectedStore.devStatus === "failed"
                                ? `Retry Failed Release (${selectedStore.devReleaseTag})`
                                : `Redeploy ${selectedStore.devReleaseTag} (Dev)`}
                            </button>
                          )}
                        </>
                      ) : (
                        <p className="text-stone-500">Development environment not configured.</p>
                      )}
                    </div>

                    {/* Production Card */}
                    <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#141010]">Production</span>
                        <StatusBadge status={resolveDisplayEnvStatus(selectedStore, "prod", runs)} />
                      </div>
                      {selectedStore.prodDeploymentId ? (
                        <>
                          <div className="text-stone-600 break-all">
                            ID: <code>{selectedStore.prodDeploymentId}</code>
                          </div>
                          <div className="text-stone-600 break-all">
                            URL: <code>{selectedStore.prodDeploymentUrl}</code>
                          </div>
                          <div className="text-stone-600">
                            Release: <strong>{selectedStore.prodReleaseTag || "—"}</strong>
                          </div>
                          <div className="text-stone-600">
                            SHA: <code>{selectedStore.prodCommitSha?.slice(0, 10) || "—"}</code>
                          </div>
                          <div className="text-stone-500">
                            Deployed: {formatTimestamp(selectedStore.prodLastDeployedAt)}
                          </div>
                          {selectedStore.prodErrorMessage && (
                            <div className="rounded bg-rose-50 p-2 text-[11px] text-rose-800 space-y-0.5">
                              <div className="font-semibold">
                                Overall status:{" "}
                                {selectedStore.prodDeploymentCompleted
                                  ? "Failed / Partially deployed"
                                  : "Failed"}
                              </div>
                              {selectedStore.prodDeploymentCompleted !== undefined && (
                                <div>
                                  Code deployment:{" "}
                                  <strong>
                                    {selectedStore.prodDeploymentCompleted
                                      ? "Successful"
                                      : "Not completed"}
                                  </strong>
                                </div>
                              )}
                              {selectedStore.prodFailedStage === "migrations" && (
                                <div>
                                  Migration execution: <strong>Failed</strong>
                                </div>
                              )}
                              {selectedStore.prodFailedStage && (
                                <div>
                                  Failed stage: <code>{selectedStore.prodFailedStage}</code>
                                </div>
                              )}
                              <div>Failure message: {selectedStore.prodErrorMessage}</div>
                              {selectedStore.prodFailedAt && (
                                <div className="text-rose-600">
                                  Failed: {formatTimestamp(selectedStore.prodFailedAt)}
                                </div>
                              )}
                            </div>
                          )}
                          {selectedStore.prodWorkflowRunUrl && (
                            <div>
                              <a
                                href={selectedStore.prodWorkflowRunUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] font-medium text-stone-700 underline hover:text-stone-900"
                              >
                                View GitHub Actions Run →
                              </a>
                            </div>
                          )}
                          {selectedStore.prodReleaseTag && permissions?.canDeployProd && (
                            <button
                              type="button"
                              onClick={() => handleOpenConfirm("prod", selectedStore.prodReleaseTag)}
                              className="mt-1 w-full rounded-md border border-rose-300 bg-white py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                            >
                              {selectedStore.prodStatus === "failed"
                                ? `Retry Failed Release (${selectedStore.prodReleaseTag})`
                                : `Redeploy ${selectedStore.prodReleaseTag} (Prod)`}
                            </button>
                          )}
                        </>
                      ) : (
                        <p className="text-stone-500">
                          Production environment is not configured.
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Deployment Initiation Form */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
              <h2 className="text-sm font-semibold text-[#141010]">Deploy Approved Release</h2>

              {releasesError && (
                <div className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  <span>GitHub API unavailable: {releasesError}</span>
                  <button
                    type="button"
                    onClick={loadReleases}
                    className="underline font-medium"
                  >
                    Retry
                  </button>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    1. Target Environment
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTargetEnv("dev")}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                        targetEnv === "dev"
                          ? "border-[#141010] bg-[#141010] text-white"
                          : "border-stone-200 bg-white text-stone-700"
                      }`}
                    >
                      Development
                    </button>
                    <button
                      type="button"
                      disabled={!permissions?.canDeployProd}
                      onClick={() => setTargetEnv("prod")}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium disabled:opacity-40 ${
                        targetEnv === "prod"
                          ? "border-rose-700 bg-rose-700 text-white"
                          : "border-stone-200 bg-white text-stone-700"
                      }`}
                    >
                      Production {!permissions?.canDeployProd ? "(Restricted)" : ""}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="release-select"
                    className="block text-xs font-medium text-stone-600 mb-1"
                  >
                    2. Approved GitHub Release
                  </label>
                  <select
                    id="release-select"
                    value={selectedTag}
                    onChange={(e) => setSelectedTag(e.target.value)}
                    disabled={loadingReleases || releases.length === 0}
                    className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs focus:border-[#141010] focus:outline-none"
                  >
                    {releases.length === 0 ? (
                      <option value="">
                        {loadingReleases ? "Loading releases..." : "No releases available"}
                      </option>
                    ) : (
                      releases.map((r) => (
                        <option key={r.id} value={r.tagName} disabled={!r.verified}>
                          {r.tagName} {r.prerelease ? "(Prerelease)" : ""}{" "}
                          {r.commitSha ? `— ${r.commitSha.slice(0, 8)}` : "(Unverified SHA)"}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {selectedRelease && (
                  <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs space-y-1">
                    <div>
                      <span className="text-stone-500">Release:</span>{" "}
                      <strong>{selectedRelease.name}</strong>{" "}
                      {selectedRelease.prerelease && (
                        <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                          Prerelease
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-stone-500">Commit SHA:</span>{" "}
                      <code>{selectedRelease.commitSha || "Unverified"}</code>
                    </div>
                    <div>
                      <span className="text-stone-500">Published:</span>{" "}
                      {formatTimestamp(selectedRelease.publishedAt)}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canOpenConfirm}
                  onClick={() => handleOpenConfirm()}
                  className={`w-full rounded-lg px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40 ${
                    targetEnv === "prod"
                      ? "bg-rose-700 hover:bg-rose-800"
                      : "bg-[#141010] hover:bg-stone-800"
                  }`}
                >
                  Review &amp; Confirm {targetEnv === "prod" ? "Production" : "Development"} Deploy
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* F. GitHub Actions Workflow Runs */}
        <section className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#141010]">
              Recent GitHub Actions Executions
            </h2>
            <button
              type="button"
              onClick={loadRuns}
              className="text-xs font-medium text-stone-600 hover:text-[#141010]"
            >
              Refresh Runs
            </button>
          </div>

          {runsError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {runsError}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 text-stone-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Workflow Run</th>
                  <th className="py-2 px-2 font-medium">Status</th>
                  <th className="py-2 px-2 font-medium">Commit</th>
                  <th className="py-2 px-2 font-medium">Started</th>
                  <th className="py-2 px-2 font-medium">Updated</th>
                  <th className="py-2 pl-2 font-medium">Logs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {loadingRuns ? (
                  <tr>
                    <td colSpan={6} className="py-5 text-center text-stone-500">
                      Loading GitHub Actions runs...
                    </td>
                  </tr>
                ) : runs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-5 text-center text-stone-500">
                      No workflow runs recorded yet.
                    </td>
                  </tr>
                ) : (
                  runs.map((run) => (
                    <tr key={run.id}>
                      <td className="py-2.5 pr-3 font-medium text-[#141010]">
                        {run.displayTitle}
                      </td>
                      <td className="py-2.5 px-2">
                        <StatusBadge status={run.displayStatus} />
                      </td>
                      <td className="py-2.5 px-2">
                        <code>{run.headSha.slice(0, 8)}</code>
                      </td>
                      <td className="py-2.5 px-2 text-stone-500">
                        {formatTimestamp(run.runStartedAt || run.createdAt)}
                      </td>
                      <td className="py-2.5 px-2 text-stone-500">
                        {formatTimestamp(run.updatedAt)}
                      </td>
                      <td className="py-2.5 pl-2">
                        <a
                          href={run.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-[#141010] underline"
                        >
                          View Run ↗
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Pre-Deployment Confirmation Modal */}
      {confirmOpen && selectedStore && selectedRelease && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-deploy-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-xl space-y-4">
            <h3 id="confirm-deploy-title" className="text-base font-semibold text-[#141010]">
              Confirm {targetEnv === "prod" ? "PRODUCTION" : "Development"} Backend Deployment
            </h3>

            {targetEnv === "prod" && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <strong>Production Warning:</strong> This will deploy backend code and run pending
                migrations on the live Production database for{" "}
                <strong>{selectedStore.name}</strong>.
              </div>
            )}

            <dl className="grid grid-cols-3 gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
              <dt className="text-stone-500">Store</dt>
              <dd className="col-span-2 font-medium">
                {selectedStore.name} (<code>{selectedStore.slug}</code>)
              </dd>
              <dt className="text-stone-500">Environment</dt>
              <dd className="col-span-2 font-semibold uppercase">{targetEnv}</dd>
              <dt className="text-stone-500">Deployment ID</dt>
              <dd className="col-span-2">
                <code>{targetDeploymentId}</code>
              </dd>
              <dt className="text-stone-500">Deployment URL</dt>
              <dd className="col-span-2 break-all">
                <code>{targetDeploymentUrl}</code>
              </dd>
              <dt className="text-stone-500">Release Tag</dt>
              <dd className="col-span-2 font-medium">{selectedRelease.tagName}</dd>
              <dt className="text-stone-500">Commit SHA</dt>
              <dd className="col-span-2 break-all">
                <code>{selectedRelease.commitSha}</code>
              </dd>
            </dl>

            {targetEnv === "prod" && (
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Type <code>{selectedStore.slug}</code> to confirm Production deployment:
                </label>
                <input
                  type="text"
                  value={prodConfirmInput}
                  onChange={(e) => setProdConfirmInput(e.target.value)}
                  placeholder={selectedStore.slug}
                  className="w-full rounded-lg border border-rose-300 px-3 py-2 text-sm focus:border-rose-600 focus:outline-none"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={dispatching}
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-stone-200 px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  dispatching ||
                  (targetEnv === "prod" && prodConfirmInput.trim() !== selectedStore.slug)
                }
                onClick={handleConfirmDispatch}
                className={`rounded-lg px-4 py-2 text-xs font-medium text-white disabled:opacity-40 ${
                  targetEnv === "prod"
                    ? "bg-rose-700 hover:bg-rose-800"
                    : "bg-[#141010] hover:bg-stone-800"
                }`}
              >
                {dispatching ? "Dispatching..." : "Confirm & Dispatch"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
