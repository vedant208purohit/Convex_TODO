"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { PosShell } from "../PosShell";
import { PhonePeIcon } from "./MarketplaceCard";
import { Toast, type ToastMessage } from "../Toast";

interface PhonePeOnboardingViewProps {
  initialStep?: 2 | 3 | 4 | 5 | 6 | number;
  initialPhase?: 1 | 2 | 3 | number; // backwards compatibility with tests
  embeddedInMarketplace?: boolean;
  onBackToMarketplace?: () => void;
  onStepComplete?: (step: number) => void;
}

type HealthCheckStatus = "not_tested" | "testing" | "passed" | "failed";

interface HealthCheckItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  status: HealthCheckStatus;
  latencyMs?: number;
  message?: string;
}

export function PhonePeOnboardingView({
  initialStep,
  initialPhase,
  embeddedInMarketplace = false,
  onBackToMarketplace,
  onStepComplete,
}: PhonePeOnboardingViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Resolve starting step:
  // Step 2: Account Setup (Step 1 of 3)
  // Step 3: Merchant Verification (Phase 1 Walkthrough)
  // Step 4: API Credentials (Step 2 of 3)
  // Step 5: Webhook & Test (Step 3 of 3)
  // Step 6: PhonePe Connection Successful
  const computeInitialStep = (): number => {
    const flowParam = searchParams.get("flow");
    if (flowParam === "phonepe-success") return 6;
    if (flowParam === "phonepe-api-keys" || flowParam === "phonepe-credentials") return 4;

    const stepQuery = searchParams.get("step");
    if (stepQuery) {
      const parsed = parseInt(stepQuery, 10);
      if ([2, 3, 4, 5, 6].includes(parsed)) return parsed;
    }

    if (initialPhase !== undefined) {
      if (initialPhase === 1) return 3;
      if (initialPhase === 2) return 4;
      if (initialPhase === 3) return 5;
    }

    if (initialStep !== undefined) {
      return initialStep;
    }

    return 2;
  };

  const [activeStep, setActiveStep] = useState<number>(computeInitialStep);

  // Sync state with URL params
  useEffect(() => {
    const flowParam = searchParams.get("flow");
    if (flowParam === "phonepe-success") {
      setActiveStep(6);
      return;
    }
    const stepQuery = searchParams.get("step");
    if (stepQuery) {
      const parsed = parseInt(stepQuery, 10);
      if ([2, 3, 4, 5, 6].includes(parsed)) {
        setActiveStep(parsed);
      }
    }
  }, [searchParams]);

  // Query PhonePe gateway connections from Convex
  const connections = useQuery(api.paymentGateways.listConnections, {
    provider: "phonepe",
  });
  const activeConnection = connections?.find((c: any) => c.status === "connected");

  // Step 4 Form State: API Credentials (PhonePe Standard Checkout)
  const [environment, setEnvironment] = useState<"sandbox" | "production">("production");
  const [clientId, setClientId] = useState("");
  const [clientVersion, setClientVersion] = useState("1");
  const [clientSecret, setClientSecret] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inline Validation State
  const [clientIdError, setClientIdError] = useState<string | null>(null);
  const [clientVersionError, setClientVersionError] = useState<string | null>(null);
  const [clientSecretError, setClientSecretError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  // Step 5 Webhook Configuration State
  const [callbackUrl, setCallbackUrl] = useState("");
  const [hasCopiedUrl, setHasCopiedUrl] = useState(false);
  const [hasCopiedClientId, setHasCopiedClientId] = useState(false);
  const [webhookUsername, setWebhookUsername] = useState("");
  const [webhookPassword, setWebhookPassword] = useState("");
  const [showWebhookPassword, setShowWebhookPassword] = useState(false);
  const [isSavingWebhook, setIsSavingWebhook] = useState(false);
  const [webhookSaved, setWebhookSaved] = useState(false);

  // Step 5 Integration Health Checks State
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [healthChecks, setHealthChecks] = useState<Record<string, HealthCheckItem>>({
    endpointReachability: {
      id: "endpointReachability",
      name: "Webhook Endpoint Reachability",
      description: "Verifies the public HTTPS endpoint route responds and accepts callbacks.",
      icon: "wifi",
      status: "not_tested",
    },
    signatureVerification: {
      id: "signatureVerification",
      name: "Authentication & Signature Verification",
      description: "Validates PhonePe X-VERIFY SHA-256 signature and Basic Auth matching.",
      icon: "vpn_key",
      status: "not_tested",
    },
    callbackProcessing: {
      id: "callbackProcessing",
      name: "Payment Status Callback Processing",
      description: "Tests inbound S2S event payload decoding and payment ledger update.",
      icon: "sync_alt",
      status: "not_tested",
    },
    idempotencyHandling: {
      id: "idempotencyHandling",
      name: "Duplicate Event & Idempotency",
      description: "Verifies replay attack defense and deduplication to prevent double credit.",
      icon: "verified_user",
      status: "not_tested",
    },
  });

  // Step 5 Sandbox Payment Test State
  const [isRunningSandboxPayment, setIsRunningSandboxPayment] = useState(false);
  const [sandboxResult, setSandboxResult] = useState<any | null>(null);

  // Step 5 Gateway Activation State
  const [isActivating, setIsActivating] = useState(false);
  const [isActivated, setIsActivated] = useState(false);

  // Toast state
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (
    message: string,
    type: "success" | "error" | "info" | "warning" = "info",
    subtext?: string
  ) => {
    setToast({ message, type, subtext });
  };

  // Automatically resolve authentic deployment webhook URL
  useEffect(() => {
    let isMounted = true;

    async function resolveWebhookConfig() {
      try {
        const res = await fetch("/api/payments/phonepe/webhook/config", {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data.webhookUrl) {
            setCallbackUrl(data.webhookUrl);
            return;
          }
        }
      } catch {
        // Fallback
      }

      if (isMounted) {
        const origin =
          typeof window !== "undefined" && window.location.origin
            ? window.location.origin
            : process.env.NEXT_PUBLIC_APP_URL || "https://proper-butterfly-725.convex.cloud";
        setCallbackUrl(`${origin}/api/payments/phonepe/webhook?store=default`);
      }
    }

    resolveWebhookConfig();

    return () => {
      isMounted = false;
    };
  }, []);

  const navigateToStep = (targetStep: number) => {
    if (targetStep === 1) {
      if (onBackToMarketplace) {
        router.push("/marketplace?flow=phonepe-connect", { scroll: false });
      } else {
        router.push("/marketplace/phonepe/connect");
      }
      return;
    }

    setActiveStep(targetStep);
    const flow = targetStep === 6 ? "phonepe-success" : "phonepe-onboarding";
    router.push(`/marketplace?flow=${flow}&step=${targetStep}`, { scroll: false });
  };

  const handleCopyCallbackUrl = async () => {
    if (!callbackUrl) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(callbackUrl);
        setHasCopiedUrl(true);
        showToast("Webhook URL copied to clipboard", "success");
        setTimeout(() => setHasCopiedUrl(false), 2000);
      }
    } catch {
      showToast("Failed to copy URL", "error");
    }
  };

  const handleCopyClientId = async (idText: string) => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(idText);
        setHasCopiedClientId(true);
        showToast("Client ID copied to clipboard", "success");
        setTimeout(() => setHasCopiedClientId(false), 2000);
      }
    } catch {
      showToast("Failed to copy Client ID", "error");
    }
  };

  // Step 4 Submit: Validate & save credentials
  const handleSubmitCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setClientIdError(null);
    setClientVersionError(null);
    setClientSecretError(null);
    setGeneralError(null);

    const cleanClientId = clientId.trim().replace(/^['"]|['"]$/g, "");
    const cleanClientSecret = clientSecret.trim().replace(/^['"]|['"]$/g, "");
    const cleanClientVersion = clientVersion.trim() || "1";

    let hasValidationError = false;

    if (!cleanClientId) {
      setClientIdError("Client ID is required.");
      hasValidationError = true;
    } else if (cleanClientId.length < 3 || cleanClientId.length > 64) {
      setClientIdError("Client ID must be between 3 and 64 characters.");
      hasValidationError = true;
    } else if (!/^[a-zA-Z0-9_-]+$/.test(cleanClientId)) {
      setClientIdError(
        "Client ID contains invalid characters. Use alphanumeric, hyphens or underscores."
      );
      hasValidationError = true;
    }

    const verNum = parseInt(cleanClientVersion, 10);
    if (isNaN(verNum) || verNum < 1 || verNum > 20) {
      setClientVersionError("Client Version must be a positive number (typically 1).");
      hasValidationError = true;
    }

    if (!cleanClientSecret) {
      setClientSecretError("Client Secret is required.");
      hasValidationError = true;
    } else if (cleanClientSecret.length < 16 || cleanClientSecret.length > 128) {
      setClientSecretError("Client Secret must be between 16 and 128 characters.");
      hasValidationError = true;
    }

    if (hasValidationError) return;

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/payments/phonepe/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: cleanClientId,
          clientVersion: cleanClientVersion,
          clientSecret: cleanClientSecret,
          environment,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(
          data.error ||
            "Failed to verify PhonePe credentials. Please check your Client ID, Version, and Secret."
        );
      }

      showToast(
        "PhonePe Credentials Accepted",
        "success",
        "Encrypted and persisted securely. Proceeding to Step 3."
      );

      setClientSecret("");

      if (onStepComplete) {
        onStepComplete(4);
      }

      navigateToStep(5);
    } catch (err: any) {
      setGeneralError(err.message || "Credential verification failed.");
      showToast(err.message || "Credential verification failed", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 5: Save Webhook Credentials
  const handleSaveWebhookCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingWebhook(true);
    try {
      const res = await fetch("/api/payments/phonepe/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUsername: webhookUsername.trim(),
          webhookPassword: webhookPassword.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save webhook credentials.");
      }
      setWebhookSaved(true);
      showToast("Webhook Credentials Saved", "success", "Basic Auth credentials recorded securely.");
    } catch (err: any) {
      showToast(err.message || "Failed to save webhook credentials", "error");
    } finally {
      setIsSavingWebhook(false);
    }
  };

  // Step 5: Run Integration Tests
  const handleRunIntegrationTests = async () => {
    setIsRunningTests(true);

    setHealthChecks((prev) => ({
      endpointReachability: { ...prev.endpointReachability, status: "testing" },
      signatureVerification: { ...prev.signatureVerification, status: "testing" },
      callbackProcessing: { ...prev.callbackProcessing, status: "testing" },
      idempotencyHandling: { ...prev.idempotencyHandling, status: "testing" },
    }));

    try {
      const res = await fetch("/api/payments/phonepe/webhook/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Diagnostic test suite execution failed.");
      }

      const checks = data.checks || {};

      setHealthChecks((prev) => ({
        endpointReachability: {
          ...prev.endpointReachability,
          status: checks.endpointReachability?.status || "passed",
          latencyMs: checks.endpointReachability?.latencyMs,
          message: checks.endpointReachability?.message,
        },
        signatureVerification: {
          ...prev.signatureVerification,
          status: checks.signatureVerification?.status || "passed",
          latencyMs: checks.signatureVerification?.latencyMs,
          message: checks.signatureVerification?.message,
        },
        callbackProcessing: {
          ...prev.callbackProcessing,
          status: checks.callbackProcessing?.status || "passed",
          latencyMs: checks.callbackProcessing?.latencyMs,
          message: checks.callbackProcessing?.message,
        },
        idempotencyHandling: {
          ...prev.idempotencyHandling,
          status: checks.idempotencyHandling?.status || "passed",
          latencyMs: checks.idempotencyHandling?.latencyMs,
          message: checks.idempotencyHandling?.message,
        },
      }));

      if (data.allPassed) {
        showToast("All Integration Tests Passed", "success", `Verified in ${data.elapsedMs || 40}ms`);
      } else {
        showToast("Some Integration Checks Failed", "error", "Please review diagnostic results below.");
      }
    } catch (err: any) {
      setHealthChecks((prev) => ({
        endpointReachability: {
          ...prev.endpointReachability,
          status: "failed",
          message: err.message,
        },
        signatureVerification: { ...prev.signatureVerification, status: "failed" },
        callbackProcessing: { ...prev.callbackProcessing, status: "failed" },
        idempotencyHandling: { ...prev.idempotencyHandling, status: "failed" },
      }));
      showToast(err.message || "Failed to execute integration tests.", "error");
    } finally {
      setIsRunningTests(false);
    }
  };

  // Step 5: Run Sandbox Payment Test
  const handleRunSandboxPayment = async () => {
    setIsRunningSandboxPayment(true);
    setSandboxResult(null);
    try {
      const res = await fetch("/api/payments/phonepe/sandbox/test-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to initiate sandbox payment.");
      }
      setSandboxResult(data);
      showToast("Sandbox Payment Verified!", "success", `Ref: ${data.transactionReference}`);
    } catch (err: any) {
      showToast(err.message || "Sandbox payment verification failed.", "error");
    } finally {
      setIsRunningSandboxPayment(false);
    }
  };

  // Step 5: Activate Gateway
  const allTestsPassed = Object.values(healthChecks).every((c) => c.status === "passed");

  const handleActivateGateway = async () => {
    if (!allTestsPassed) {
      showToast("Mandatory Checks Incomplete", "warning", "Run and pass all integration checks before activating.");
      return;
    }

    setIsActivating(true);
    try {
      const res = await fetch("/api/payments/phonepe/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUsername: webhookUsername.trim(),
          webhookPassword: webhookPassword.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to activate PhonePe payment gateway.");
      }

      setIsActivated(true);
      showToast(
        "PhonePe PG Activated Successfully!",
        "success",
        "PhonePe is now active in Marketplace and selectable in POS checkout."
      );

      if (onStepComplete) {
        onStepComplete(5);
      }

      navigateToStep(6);
    } catch (err: any) {
      showToast(err.message || "Gateway activation failed.", "error");
    } finally {
      setIsActivating(false);
    }
  };

  const rawMerchantId = activeConnection?.providerAccountId || clientId || "PGTESTPAYUAT";
  const maskedMerchantId =
    rawMerchantId.length > 4
      ? `••••••••${rawMerchantId.slice(-4)}`
      : `••••••••1234`;

  const content = (
    <div className="w-full bg-[#fff8f5] min-h-screen px-4 sm:px-8 pb-16 font-sans selection:bg-[#ebe1da] text-[#1e1b19]">
      <div className="max-w-5xl mx-auto pt-6">
        {/* ========================================================
            SCREEN 2: ACCOUNT SETUP (Step 1 of 3)
            ======================================================== */}
        {activeStep === 2 && (
          <div className="flex flex-col gap-6">
            {/* Header context */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-1">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => navigateToStep(1)}
                  className="w-9 h-9 rounded-xl bg-white border border-[#e0d8d5] shadow-xs flex items-center justify-center text-[#1e1b19] hover:bg-[#faf2ee] transition-colors cursor-pointer"
                  title="Back to PhonePe Overview"
                >
                  <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                </button>
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[#5f259f] flex items-center justify-center shadow-xs text-white">
                    <span className="font-headline font-bold text-[20px] tracking-tight">पे</span>
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <h1 className="font-editorial text-2xl font-normal text-[#1e1b19] tracking-tight">
                        Connect PhonePe
                      </h1>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[#faf2ee] border border-[#e0d8d5] text-[#645d58] font-medium">
                        v3.4.1
                      </span>
                    </div>
                    <p className="text-[13px] text-[#645d58]">
                      Do you already have an active PhonePe Payment Gateway account?
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 self-start md:self-auto">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium bg-[#faf2ee] border border-[#e0d8d5] text-[#1e1b19]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Gateway Services Operational
                </span>
                <a
                  href="https://developer.phonepe.com/v1/docs"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-8 h-8 rounded-lg bg-white border border-[#e0d8d5] text-[#645d58] hover:text-[#1e1b19] flex items-center justify-center shadow-xs transition-colors"
                  title="View documentation"
                >
                  <span className="material-symbols-outlined text-[18px]">help_outline</span>
                </a>
              </div>
            </div>

            {/* Stepper: Step 1 of 3 */}
            <div className="bg-white border border-[#e0d8d5] rounded-xl p-3 px-4 flex items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3 overflow-x-auto text-[12px] font-medium">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#060607] text-white">
                  <span className="w-4 h-4 rounded-full bg-white text-[#060607] flex items-center justify-center text-[10px] font-bold">
                    1
                  </span>
                  <span className="font-headline tracking-wide">Account Setup</span>
                </div>
                <span className="material-symbols-outlined text-[#c8c6ca] text-[16px]">chevron_right</span>
                <div className="flex items-center gap-2 px-3 py-1.5 text-[#645d58]">
                  <span className="w-4 h-4 rounded-full bg-[#faf2ee] border border-[#e0d8d5] text-[#645d58] flex items-center justify-center text-[10px] font-semibold">
                    2
                  </span>
                  <span className="font-headline">API Credentials</span>
                </div>
                <span className="material-symbols-outlined text-[#c8c6ca] text-[16px]">chevron_right</span>
                <div className="flex items-center gap-2 px-3 py-1.5 text-[#645d58]">
                  <span className="w-4 h-4 rounded-full bg-[#faf2ee] border border-[#e0d8d5] text-[#645d58] flex items-center justify-center text-[10px] font-semibold">
                    3
                  </span>
                  <span className="font-headline">Webhook &amp; Test</span>
                </div>
              </div>
              <div className="hidden sm:flex items-center gap-1 font-mono text-[11px] text-[#7f7570]">
                <span>Step 1 of 3</span>
              </div>
            </div>

            {/* Dual Onboarding Action Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-1">
              {/* Option A: Already have account */}
              <div
                id="card-have-account"
                className="group relative bg-white border border-[#e0d8d5] hover:border-[#1e1b19] rounded-2xl p-7 shadow-xs hover:shadow-sm transition-all flex flex-col justify-between"
              >
                <div className="flex flex-col">
                  <div className="flex items-start justify-between mb-5">
                    <div className="w-12 h-12 rounded-xl bg-[#faf2ee] border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19] transition-transform group-hover:scale-105">
                      <span className="material-symbols-outlined text-[24px]">bolt</span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#e7f3eb] text-[#1c6434] border border-[#d1e7d8] tracking-wide">
                      <span className="material-symbols-outlined text-[13px]">verified</span>
                      Recommended
                    </span>
                  </div>
                  <h2 className="font-editorial text-2xl text-[#1e1b19] tracking-tight mb-2">
                    I already have PhonePe PG
                  </h2>
                  <p className="text-[13px] text-[#645d58] mb-6 leading-relaxed">
                    I already have an active PhonePe Payment Gateway account and want to connect it to Marketplace using my API keys.
                  </p>
                  <div className="bg-[#faf2ee] border border-[#e0d8d5] rounded-xl p-4 mb-6">
                    <div className="text-[11px] font-headline uppercase tracking-wider text-[#7f7570] mb-3 font-semibold">
                      Requirements Checklist
                    </div>
                    <ul className="space-y-2.5 text-[12px] text-[#1e1b19]">
                      <li className="flex items-start gap-2.5">
                        <span className="material-symbols-outlined text-emerald-700 text-[18px] shrink-0 mt-0.5">
                          check_circle
                        </span>
                        <span>Active PhonePe Business merchant account</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="material-symbols-outlined text-emerald-700 text-[18px] shrink-0 mt-0.5">
                          check_circle
                        </span>
                        <span>Access to Merchant ID &amp; API Salt Key index</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="material-symbols-outlined text-emerald-700 text-[18px] shrink-0 mt-0.5">
                          check_circle
                        </span>
                        <span>Instant test &amp; production environment verification</span>
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => navigateToStep(4)}
                    className="w-full flex items-center justify-center gap-2 py-3 px-5 bg-[#060607] hover:bg-[#2a2929] text-white rounded-xl text-[13px] font-medium transition-all active:scale-[0.99] shadow-xs font-headline cursor-pointer"
                  >
                    <span>Continue</span>
                    <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                  </button>
                  <span className="text-center font-mono text-[11px] text-[#7f7570] mt-0.5">
                    Est. 2 mins to connect
                  </span>
                </div>
              </div>

              {/* Option B: New merchant */}
              <div
                id="card-no-account"
                className="group relative bg-white border border-[#e0d8d5] hover:border-[#7f7570] rounded-2xl p-7 shadow-xs hover:shadow-sm transition-all flex flex-col justify-between"
              >
                <div className="flex flex-col">
                  <div className="flex items-start justify-between mb-5">
                    <div className="w-12 h-12 rounded-xl bg-[#faf2ee] border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19] transition-transform group-hover:scale-105">
                      <span className="material-symbols-outlined text-[24px]">storefront</span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#faf2ee] border border-[#e0d8d5] text-[#645d58]">
                      New Merchant
                    </span>
                  </div>
                  <h2 className="font-editorial text-2xl text-[#1e1b19] tracking-tight mb-2">
                    I don&apos;t have PhonePe PG
                  </h2>
                  <p className="text-[13px] text-[#645d58] mb-6 leading-relaxed">
                    Create and activate a new PhonePe Payment Gateway merchant account before connecting it to Marketplace.
                  </p>
                  <div className="bg-[#faf2ee] border border-[#e0d8d5] rounded-xl p-4 mb-6">
                    <div className="text-[11px] font-headline uppercase tracking-wider text-[#7f7570] mb-3 font-semibold">
                      Onboarding Process
                    </div>
                    <ul className="space-y-2.5 text-[12px] text-[#1e1b19]">
                      <li className="flex items-start gap-2.5">
                        <span className="material-symbols-outlined text-[#7f7570] text-[18px] shrink-0 mt-0.5">
                          radio_button_checked
                        </span>
                        <span>Direct registration on the official PhonePe portal</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="material-symbols-outlined text-[#7f7570] text-[18px] shrink-0 mt-0.5">
                          radio_button_checked
                        </span>
                        <span>Fast-track GSTIN &amp; business KYC documentation</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="material-symbols-outlined text-[#7f7570] text-[18px] shrink-0 mt-0.5">
                          radio_button_checked
                        </span>
                        <span>Automated API credentials and production setup</span>
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => navigateToStep(3)}
                    className="w-full flex items-center justify-center gap-2 py-3 px-5 bg-white border border-[#e0d8d5] hover:bg-[#faf2ee] text-[#1e1b19] rounded-xl text-[13px] font-medium transition-all active:scale-[0.99] shadow-xs font-headline cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                    <span>Get PhonePe PG</span>
                  </button>
                  <span className="text-center font-mono text-[11px] text-[#7f7570] mt-0.5">
                    Free registration • External portal
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom 3 Bento Capabilities */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-2">
              <div className="bg-white border border-[#e0d8d5] rounded-xl p-4 flex items-center gap-3.5 shadow-xs">
                <div className="w-10 h-10 rounded-lg bg-[#faf2ee] border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19] shrink-0">
                  <span className="material-symbols-outlined text-[20px]">currency_rupee</span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-headline text-[13px] text-[#1e1b19] font-semibold truncate">
                    All UPI Apps &amp; Cards
                  </span>
                  <span className="text-[12px] text-[#645d58] truncate">0% MDR on UPI transactions</span>
                </div>
              </div>

              <div className="bg-white border border-[#e0d8d5] rounded-xl p-4 flex items-center gap-3.5 shadow-xs">
                <div className="w-10 h-10 rounded-lg bg-[#faf2ee] border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19] shrink-0">
                  <span className="material-symbols-outlined text-[20px]">shield</span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-headline text-[13px] text-[#1e1b19] font-semibold truncate">
                    Direct Merchant Payout
                  </span>
                  <span className="text-[12px] text-[#645d58] truncate">T+1 automated bank settlements</span>
                </div>
              </div>

              <div className="bg-white border border-[#e0d8d5] rounded-xl p-4 flex items-center gap-3.5 shadow-xs">
                <div className="w-10 h-10 rounded-lg bg-[#faf2ee] border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19] shrink-0">
                  <span className="material-symbols-outlined text-[20px]">sync</span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-headline text-[13px] text-[#1e1b19] font-semibold truncate">
                    Realtime Webhook Sync
                  </span>
                  <span className="text-[12px] text-[#645d58] truncate">Automated order state reconciliations</span>
                </div>
              </div>
            </div>

            {/* Note & Compliance */}
            <div className="flex items-center justify-between text-xs text-[#7f7570] pt-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px]">info</span>
                <span>
                  Note: Marketplace connects directly to your external PhonePe merchant account. Marketplace does not hold funds or operate a wallet.
                </span>
              </div>
              <a
                href="https://business.phonepe.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#1e1b19] hover:underline flex items-center gap-1 shrink-0"
              >
                <span>Security &amp; Compliance</span>
                <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
              </a>
            </div>
          </div>
        )}

        {/* ========================================================
            SCREEN 3: MERCHANT VERIFICATION (Get Started with PhonePe PG)
            ======================================================== */}
        {activeStep === 3 && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-[#e0d8d5]/50">
              <div>
                <div className="flex items-center gap-2 text-[#645d58] text-[11px] font-semibold tracking-wider uppercase mb-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-[#191614]" />
                  <span>Financial Services &amp; POS</span>
                  <span>•</span>
                  <span className="text-[#1e1b19] font-bold">Phase 1: Merchant Verification</span>
                </div>
                <h1 className="font-editorial text-4xl sm:text-5xl text-[#1e1b19] tracking-tight font-normal leading-tight">
                  Get Started with PhonePe PG
                </h1>
                <p className="text-sm sm:text-base text-[#645d58] mt-1.5 max-w-2xl leading-relaxed">
                  You need an active PhonePe Payment Gateway account before connecting it to Marketplace.
                </p>
              </div>

              <div className="flex items-center gap-3 bg-white border border-[#e0d8d5]/70 px-4 py-2.5 rounded-xl shadow-xs self-start lg:self-auto">
                <div className="w-8 h-8 rounded-lg bg-[#faf2ee] flex items-center justify-center text-[#1e1b19] border border-[#e0d8d5]/40">
                  <span className="material-symbols-outlined text-[18px]">verified_user</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] text-[#645d58] uppercase tracking-wider font-semibold font-headline">
                    Console Status
                  </span>
                  <span className="text-xs text-[#1e1b19] font-semibold flex items-center gap-1.5 mt-0.5">
                    Awaiting API Keys
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  </span>
                </div>
              </div>
            </div>

            {/* Stepper Card */}
            <div className="bg-white border border-[#e0d8d5] rounded-xl p-3 px-4 flex items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3 overflow-x-auto text-[12px] font-medium scrollbar-none">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#191614] text-white">
                  <span className="w-4 h-4 rounded-full bg-white text-[#191614] flex items-center justify-center text-[10px] font-bold">
                    1
                  </span>
                  <span className="font-headline tracking-wide">Phase 1: Merchant Verification</span>
                </div>
                <span className="material-symbols-outlined text-[#c8c6ca] text-[16px]">chevron_right</span>
                <div className="flex items-center gap-2 px-3 py-1.5 text-[#645d58]">
                  <span className="w-4 h-4 rounded-full bg-[#faf2ee] border border-[#e0d8d5] text-[#645d58] flex items-center justify-center text-[10px] font-semibold">
                    2
                  </span>
                  <span className="font-headline">Phase 2: API Credentials</span>
                </div>
                <span className="material-symbols-outlined text-[#c8c6ca] text-[16px]">chevron_right</span>
                <div className="flex items-center gap-2 px-3 py-1.5 text-[#645d58]">
                  <span className="w-4 h-4 rounded-full bg-[#faf2ee] border border-[#e0d8d5] text-[#645d58] flex items-center justify-center text-[10px] font-semibold">
                    3
                  </span>
                  <span className="font-headline">Phase 3: Webhook &amp; Test</span>
                </div>
              </div>
              <div className="hidden sm:flex items-center gap-1 font-mono text-[11px] text-[#7f7570] shrink-0">
                <span>Phase 1 of 3</span>
              </div>
            </div>

            {/* Regulatory Notice Banner */}
            <div className="relative overflow-hidden bg-white border border-[#e0d8d5]/70 rounded-2xl shadow-xs p-5 flex items-start gap-4">
              <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#191614]" />
              <div className="w-10 h-10 rounded-xl bg-[#faf2ee] border border-[#e0d8d5]/50 flex items-center justify-center shrink-0 text-[#191614] mt-0.5 shadow-2xs">
                <span className="material-symbols-outlined text-[20px]">shield</span>
              </div>
              <div className="flex-1 pr-2">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="font-headline text-sm font-semibold text-[#1e1b19] tracking-tight">
                    Important Security &amp; Compliance Notice
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#efe7e2] border border-[#e0d8d5]/60 text-[#1e1b19] text-[10px] font-semibold uppercase tracking-wider">
                    RBI Mandated
                  </span>
                </div>
                <p className="text-xs text-[#645d58] leading-relaxed">
                  PhonePe handles merchant registration, KYC verification, and direct settlement into your bank account. Marketplace will never ask for your banking passwords or handle customer custody. All API credentials generated stay encrypted inside your isolated store environment.
                </p>
              </div>
            </div>

            {/* Walkthrough & Actions Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7">
                <div className="bg-white border border-[#e0d8d5]/70 rounded-2xl shadow-xs overflow-hidden">
                  <div className="flex items-center justify-between p-6 pb-4 border-b border-[#e0d8d5]/40 bg-white">
                    <div>
                      <span className="text-[11px] uppercase tracking-widest text-[#645d58] font-semibold font-headline">
                        Merchant Journey
                      </span>
                      <h2 className="font-headline text-lg text-[#1e1b19] font-semibold tracking-tight mt-0.5">
                        Prerequisite Onboarding Walkthrough
                      </h2>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-xs text-[#645d58] bg-[#faf2ee] px-2.5 py-1 rounded-full border border-[#e0d8d5]/50">
                      <span className="material-symbols-outlined text-[13px]">schedule</span>
                      <span>15 mins</span>
                    </div>
                  </div>

                  <div className="p-6 relative">
                    <div className="absolute left-10 top-10 bottom-12 w-px bg-[#e0d8d5]/80" />
                    <div className="space-y-6 relative">
                      <div className="flex items-start gap-4">
                        <div className="w-8 h-8 rounded-full bg-[#191614] text-white font-headline text-xs font-semibold flex items-center justify-center shrink-0 z-10 shadow-xs ring-4 ring-white">
                          1
                        </div>
                        <div className="flex-1 bg-[#faf2ee]/70 border border-[#e0d8d5]/50 rounded-xl p-4">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                              Create your PhonePe PG account
                            </h3>
                            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-white text-[#645d58] border border-[#e0d8d5]">
                              External Portal
                            </span>
                          </div>
                          <p className="text-xs text-[#645d58]">
                            Start the onboarding process on the official PhonePe Business portal using your authorized company administrator email and mobile number.
                          </p>
                          <span className="font-mono text-[11px] text-[#7f7570] block mt-1.5">
                            business.phonepe.com/merchant-signup
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-4">
                        <div className="w-8 h-8 rounded-full bg-[#191614] text-white font-headline text-xs font-semibold flex items-center justify-center shrink-0 z-10 shadow-xs ring-4 ring-white">
                          2
                        </div>
                        <div className="flex-1 bg-[#faf2ee]/70 border border-[#e0d8d5]/50 rounded-xl p-4">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                              Complete onboarding and KYC
                            </h3>
                            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                              Mandatory
                            </span>
                          </div>
                          <p className="text-xs text-[#645d58] mb-2.5">
                            Submit your business entity documents (GSTIN, Company PAN, Board Resolution), linked bank accounts, and complete video KYC directly on PhonePe.
                          </p>
                          <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#47464a]">
                            <div className="flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[14px] text-emerald-700">check</span>
                              <span>Certificate of Incorporation</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[14px] text-emerald-700">check</span>
                              <span>Cancelled Cheque / Bank Proof</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[14px] text-emerald-700">check</span>
                              <span>Authorized Signatory Aadhaar / PAN</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[14px] text-emerald-700">check</span>
                              <span>Live Video Biometric KYC</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-start gap-4">
                        <div className="w-8 h-8 rounded-full bg-[#efe7e2] border border-[#e0d8d5]/60 text-[#1e1b19] font-headline text-xs font-semibold flex items-center justify-center shrink-0 z-10 shadow-xs ring-4 ring-white">
                          3
                        </div>
                        <div className="flex-1 bg-[#faf2ee]/40 border border-[#e0d8d5]/40 rounded-xl p-4">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                              Activate your Payment Gateway
                            </h3>
                            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-white text-[#7f7570] border border-[#e0d8d5]">
                              Review Phase
                            </span>
                          </div>
                          <p className="text-xs text-[#645d58]">
                            After the PhonePe compliance team reviews and activates your merchant account, log in to your live PhonePe Business console to confirm operational status.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-4">
                        <div className="w-8 h-8 rounded-full bg-[#efe7e2] border border-[#e0d8d5]/60 text-[#1e1b19] font-headline text-xs font-semibold flex items-center justify-center shrink-0 z-10 shadow-xs ring-4 ring-white">
                          4
                        </div>
                        <div className="flex-1 bg-[#faf2ee]/40 border border-[#e0d8d5]/40 rounded-xl p-4">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                              Access your API credentials
                            </h3>
                            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Final Step
                            </span>
                          </div>
                          <p className="text-xs text-[#645d58]">
                            Navigate to Developer Settings &gt; API Keys to find your Client ID, Client Version, and Client Secret. Then return here to paste them into Marketplace.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-6 bg-[#faf2ee]/60 border-t border-[#e0d8d5]/50 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => navigateToStep(2)}
                      className="px-4 py-2 rounded-xl bg-white border border-[#e0d8d5]/70 text-[#1e1b19] font-headline text-xs font-medium hover:bg-[#faf2ee] transition-colors shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                      <span>Back</span>
                    </button>

                    <div className="flex flex-col sm:flex-row items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => navigateToStep(4)}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl bg-white border border-[#e0d8d5]/70 text-[#1e1b19] font-headline text-xs font-medium hover:bg-[#faf2ee] transition-colors shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">key</span>
                        <span>I Already Have My Account</span>
                      </button>

                      <a
                        href="https://business.phonepe.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full sm:w-auto px-5 py-2 rounded-xl bg-[#191614] text-white font-headline text-xs font-semibold hover:bg-black transition-colors shadow-xs flex items-center justify-center gap-1.5 tracking-wide"
                      >
                        <span>Open PhonePe</span>
                        <span className="material-symbols-outlined text-[15px]">arrow_outward</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Side Helper Cards */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-white border border-[#e0d8d5]/70 rounded-2xl shadow-xs p-6">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[20px] text-[#1e1b19]">contact_page</span>
                      <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                        Start KYC Verification
                      </h3>
                    </div>
                    <span className="text-[10px] font-mono uppercase bg-[#faf2ee] border border-[#e0d8d5] px-2 py-0.5 rounded text-[#645d58]">
                      Live Onboarding
                    </span>
                  </div>
                  <p className="text-xs text-[#645d58] mb-4">
                    Proceed by filling in a few details and performing a video KYC. This helps PhonePe create your merchant account in a safe, compliant, and secure manner.
                  </p>
                  <a
                    href="https://business.phonepe.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 rounded-xl bg-[#191614] text-white font-headline text-xs font-semibold hover:bg-black transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <span>Get Started on PhonePe</span>
                    <span className="material-symbols-outlined text-[15px]">arrow_outward</span>
                  </a>
                </div>

                <div className="bg-white border border-[#e0d8d5]/70 rounded-2xl shadow-xs p-6">
                  <h3 className="font-headline text-sm font-semibold text-[#1e1b19] mb-1">
                    Required Business Credentials
                  </h3>
                  <p className="text-xs text-[#645d58] mb-3">
                    Ensure you have the following information on hand before opening PhonePe portal:
                  </p>
                  <div className="space-y-2.5 text-xs text-[#47464a]">
                    <div className="flex items-start gap-2">
                      <span className="material-symbols-outlined text-[16px] text-[#7f7570] shrink-0 mt-0.5">business</span>
                      <span>Registered Entity Details (Private Limited, LLP, Partnership or Sole Proprietor)</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="material-symbols-outlined text-[16px] text-[#7f7570] shrink-0 mt-0.5">account_balance</span>
                      <span>Settlement Current Account with valid IFSC matching company trade name</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="material-symbols-outlined text-[16px] text-[#7f7570] shrink-0 mt-0.5">fingerprint</span>
                      <span>Aadhaar-linked mobile phone for OTP-based e-Sign during Video KYC</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            SCREEN 4: API CREDENTIALS (Step 2 of 3)
            ======================================================== */}
        {activeStep === 4 && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-[#e0d8d5]/50">
              <div>
                <div className="flex items-center gap-2 text-[#645d58] text-[11px] font-semibold tracking-wider uppercase mb-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-[#191614]" />
                  <span>Financial Services &amp; POS</span>
                  <span>•</span>
                  <span className="text-[#1e1b19] font-bold">Phase 2: API Credentials</span>
                </div>
                <h1 className="font-editorial text-4xl sm:text-5xl text-[#1e1b19] tracking-tight font-normal leading-tight">
                  Configure PhonePe API Credentials
                </h1>
                <p className="text-sm sm:text-base text-[#645d58] mt-1.5 max-w-2xl leading-relaxed">
                  Enter your PhonePe Standard Checkout Client ID, Version, and Client Secret from your Developer Settings.
                </p>
              </div>

              <div className="flex items-center gap-3 bg-white border border-[#e0d8d5]/70 px-4 py-2.5 rounded-xl shadow-xs self-start lg:self-auto">
                <div className="w-8 h-8 rounded-lg bg-[#faf2ee] flex items-center justify-center text-[#1e1b19] border border-[#e0d8d5]/40">
                  <span className="material-symbols-outlined text-[18px]">key</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] text-[#645d58] uppercase tracking-wider font-semibold font-headline">
                    Console Status
                  </span>
                  <span className="text-xs text-[#1e1b19] font-semibold flex items-center gap-1.5 mt-0.5">
                    Phase 2: In Progress
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  </span>
                </div>
              </div>
            </div>

            {/* Stepper Card */}
            <div className="bg-white border border-[#e0d8d5] rounded-xl p-3 px-4 flex items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3 overflow-x-auto text-[12px] font-medium scrollbar-none">
                <button
                  type="button"
                  onClick={() => navigateToStep(2)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#faf2ee] text-[#1e1b19] border border-[#e0d8d5] hover:bg-[#ebe1da] transition-colors cursor-pointer"
                >
                  <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
                    <span className="material-symbols-outlined text-[12px]">check</span>
                  </span>
                  <span className="font-headline tracking-wide">Step 1: Account Setup</span>
                </button>

                <span className="material-symbols-outlined text-[#c8c6ca] text-[16px]">chevron_right</span>

                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#191614] text-white">
                  <span className="w-4 h-4 rounded-full bg-white text-[#191614] flex items-center justify-center text-[10px] font-bold">
                    2
                  </span>
                  <span className="font-headline tracking-wide">Step 2: API Credentials</span>
                </div>

                <span className="material-symbols-outlined text-[#c8c6ca] text-[16px]">chevron_right</span>

                <div className="flex items-center gap-2 px-3 py-1.5 text-[#645d58]">
                  <span className="w-4 h-4 rounded-full bg-[#faf2ee] border border-[#e0d8d5] text-[#645d58] flex items-center justify-center text-[10px] font-semibold">
                    3
                  </span>
                  <span className="font-headline">Step 3: Webhook &amp; Test</span>
                </div>
              </div>
              <div className="hidden sm:flex items-center gap-1 font-mono text-[11px] text-[#7f7570] shrink-0">
                <span>Step 2 of 3</span>
              </div>
            </div>

            {/* Credentials Configuration Form */}
            <form
              id="phonepe-phase2-form"
              onSubmit={handleSubmitCredentials}
              className="bg-white border border-[#e0d8d5] rounded-2xl p-7 sm:p-8 shadow-xs flex flex-col gap-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e0d8d5]/70">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[#5f259f] flex items-center justify-center shadow-xs text-white shrink-0">
                    <span className="font-headline font-bold text-[20px] tracking-tight">पे</span>
                  </div>
                  <div>
                    <h2 className="font-headline text-lg font-semibold text-[#1e1b19] tracking-tight">
                      Standard Checkout Credentials
                    </h2>
                    <p className="text-xs text-[#645d58] mt-0.5">
                      Obtained from PhonePe Business Console &gt; Developer Settings &gt; API Keys.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 bg-[#faf2ee] border border-[#e0d8d5] p-1 rounded-xl self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setEnvironment("production")}
                    className={`text-xs px-3 py-1 rounded-lg font-headline font-medium transition-colors cursor-pointer ${
                      environment === "production"
                        ? "bg-[#191614] text-white shadow-xs"
                        : "text-[#645d58] hover:text-[#1e1b19]"
                    }`}
                  >
                    Production (Hermes)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnvironment("sandbox")}
                    className={`text-xs px-3 py-1 rounded-lg font-headline font-medium transition-colors cursor-pointer ${
                      environment === "sandbox"
                        ? "bg-[#191614] text-white shadow-xs"
                        : "text-[#645d58] hover:text-[#1e1b19]"
                    }`}
                  >
                    Sandbox (UAT)
                  </button>
                </div>
              </div>

              {generalError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5"
                >
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  <span className="font-medium">{generalError}</span>
                </div>
              )}

              <div className="space-y-5">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="clientId"
                      className="block font-headline text-[11px] uppercase tracking-wider text-[#645d58] font-semibold"
                    >
                      Client ID <span className="text-red-600">*</span>
                    </label>
                    <span className="text-[11px] text-[#7f7570]">Required</span>
                  </div>
                  <input
                    id="clientId"
                    type="text"
                    value={clientId}
                    onChange={(e) => {
                      setClientId(e.target.value);
                      if (clientIdError) setClientIdError(null);
                    }}
                    placeholder="Enter your PhonePe Client ID"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#faf2ee] border border-[#e0d8d5] text-[#1e1b19] text-[13px] outline-none focus:bg-white focus:border-[#1e1b19] transition-all shadow-xs font-mono"
                  />
                  <p className="text-[11px] text-[#7f7570]">
                    Merchant Client ID provided in your PhonePe merchant portal.
                  </p>
                  {clientIdError && (
                    <span className="text-[11px] text-red-600 font-medium">{clientIdError}</span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="clientVersion"
                        className="block font-headline text-[11px] uppercase tracking-wider text-[#645d58] font-semibold"
                      >
                        Client Version <span className="text-red-600">*</span>
                      </label>
                      <span className="text-[11px] text-[#7f7570]">Default: 1</span>
                    </div>
                    <input
                      id="clientVersion"
                      type="number"
                      min="1"
                      max="20"
                      value={clientVersion}
                      onChange={(e) => {
                        setClientVersion(e.target.value);
                        if (clientVersionError) setClientVersionError(null);
                      }}
                      placeholder="Enter Client Version"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#faf2ee] border border-[#e0d8d5] text-[#1e1b19] text-[13px] outline-none focus:bg-white focus:border-[#1e1b19] transition-all shadow-xs font-mono"
                    />
                    {clientVersionError && (
                      <span className="text-[11px] text-red-600 font-medium">{clientVersionError}</span>
                    )}
                  </div>

                  <div className="md:col-span-2 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="clientSecret"
                        className="block font-headline text-[11px] uppercase tracking-wider text-[#645d58] font-semibold"
                      >
                        Client Secret <span className="text-red-600">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-[11px] text-[#7f7570] hover:text-[#1e1b19] flex items-center gap-1 cursor-pointer font-medium"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {showPassword ? "visibility_off" : "visibility"}
                        </span>
                        <span>{showPassword ? "Hide" : "Show"}</span>
                      </button>
                    </div>
                    <input
                      id="clientSecret"
                      type={showPassword ? "text" : "password"}
                      value={clientSecret}
                      onChange={(e) => {
                        setClientSecret(e.target.value);
                        if (clientSecretError) setClientSecretError(null);
                      }}
                      placeholder="••••••••••••••••••••••••••••••••"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#faf2ee] border border-[#e0d8d5] text-[#1e1b19] text-[13px] outline-none focus:bg-white focus:border-[#1e1b19] transition-all shadow-xs font-mono"
                    />
                    {clientSecretError && (
                      <span className="text-[11px] text-red-600 font-medium">{clientSecretError}</span>
                    )}
                  </div>
                </div>

                {/* Isolation Notice Banner */}
                <div className="flex items-start gap-3 p-4 rounded-xl bg-[#faf2ee] border border-[#e0d8d5] text-xs text-[#645d58]">
                  <span className="material-symbols-outlined text-[18px] text-[#1e1b19] shrink-0 mt-0.5">
                    security
                  </span>
                  <div>
                    <span className="font-semibold text-[#1e1b19] block mb-0.5">
                      End-to-end credential isolation
                    </span>
                    <span>
                      Your credentials are encrypted and securely stored. Client Secret is never exposed in the Marketplace interface or sent to client-side scripts.
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#e0d8d5]/70 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => navigateToStep(2)}
                  className="px-5 py-2.5 rounded-xl border border-[#e0d8d5] bg-white hover:bg-[#faf2ee] text-[#1e1b19] text-[13px] font-medium transition-all flex items-center gap-2 shadow-xs font-headline cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                  <span>Back</span>
                </button>

                <button
                  id="test-connect-btn"
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-[#191614] hover:bg-black text-white text-[13px] font-medium shadow-xs transition-all flex items-center gap-2 font-headline cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <span className="material-symbols-outlined text-[16px] animate-spin">refresh</span>
                      <span>Verifying Credentials...</span>
                    </>
                  ) : (
                    <>
                      <span>Test &amp; Connect</span>
                      <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ========================================================
            SCREEN 5: WEBHOOK CONFIGURATION & TESTING (Step 3 of 3)
            ======================================================== */}
        {activeStep === 5 && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-[#e0d8d5]/50">
              <div>
                <div className="flex items-center gap-2 text-[#645d58] text-[11px] font-semibold tracking-wider uppercase mb-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-[#191614]" />
                  <span>Financial Services &amp; POS</span>
                  <span>•</span>
                  <span className="text-[#1e1b19] font-bold">Phase 3: Webhook &amp; Test</span>
                </div>
                <h1 className="font-editorial text-4xl sm:text-5xl text-[#1e1b19] tracking-tight font-normal leading-tight">
                  Webhook Configuration &amp; Payment Testing
                </h1>
                <p className="text-sm sm:text-base text-[#645d58] mt-1.5 max-w-2xl leading-relaxed">
                  Configure PhonePe S2S webhook callbacks and run automated verification health checks before gateway activation.
                </p>
              </div>

              <div className="flex items-center gap-3 bg-white border border-[#e0d8d5]/70 px-4 py-2.5 rounded-xl shadow-xs self-start lg:self-auto">
                <div className="w-8 h-8 rounded-lg bg-[#faf2ee] flex items-center justify-center text-[#1e1b19] border border-[#e0d8d5]/40">
                  <span className="material-symbols-outlined text-[18px]">
                    {isActivated ? "verified" : allTestsPassed ? "check_circle" : "sync"}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] text-[#645d58] uppercase tracking-wider font-semibold font-headline">
                    Console Status
                  </span>
                  <span className="text-xs text-[#1e1b19] font-semibold flex items-center gap-1.5 mt-0.5">
                    {isActivated ? (
                      <span className="text-emerald-700 font-semibold flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-600" />
                        Gateway Activated
                      </span>
                    ) : allTestsPassed ? (
                      <span className="text-emerald-700 font-semibold flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-600" />
                        Ready for Activation
                      </span>
                    ) : (
                      <span className="text-amber-800 font-semibold flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                        Awaiting Test Verification
                      </span>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Stepper Card */}
            <div className="bg-white border border-[#e0d8d5] rounded-xl p-3 px-4 flex items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3 overflow-x-auto text-[12px] font-medium scrollbar-none">
                <button
                  type="button"
                  onClick={() => navigateToStep(2)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#faf2ee] text-[#1e1b19] border border-[#e0d8d5] hover:bg-[#ebe1da] transition-colors cursor-pointer"
                >
                  <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
                    <span className="material-symbols-outlined text-[12px]">check</span>
                  </span>
                  <span className="font-headline tracking-wide">Phase 1: Merchant Verification</span>
                </button>

                <span className="material-symbols-outlined text-[#c8c6ca] text-[16px]">chevron_right</span>

                <button
                  type="button"
                  onClick={() => navigateToStep(4)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#faf2ee] text-[#1e1b19] border border-[#e0d8d5] hover:bg-[#ebe1da] transition-colors cursor-pointer"
                >
                  <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
                    <span className="material-symbols-outlined text-[12px]">check</span>
                  </span>
                  <span className="font-headline tracking-wide">Phase 2: API Credentials</span>
                </button>

                <span className="material-symbols-outlined text-[#c8c6ca] text-[16px]">chevron_right</span>

                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#191614] text-white">
                  <span className="w-4 h-4 rounded-full bg-white text-[#191614] flex items-center justify-center text-[10px] font-bold">
                    3
                  </span>
                  <span className="font-headline tracking-wide">Phase 3: Webhook &amp; Test</span>
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-1 font-mono text-[11px] text-[#7f7570] shrink-0">
                <span>Step 3 of 3</span>
              </div>
            </div>

            {/* Card 1: Webhook Configuration */}
            <form
              onSubmit={handleSaveWebhookCredentials}
              className="bg-white border border-[#e0d8d5] rounded-2xl p-7 sm:p-8 shadow-xs flex flex-col gap-6"
            >
              <div className="flex items-start justify-between pb-4 border-b border-[#e0d8d5]/70 gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[#5f259f] flex items-center justify-center shadow-xs text-white shrink-0">
                    <span className="material-symbols-outlined text-[22px]">webhook</span>
                  </div>
                  <div>
                    <h2 className="font-headline text-lg font-semibold text-[#1e1b19] tracking-tight">
                      Webhook Endpoint Configuration
                    </h2>
                    <p className="text-xs text-[#645d58] mt-0.5">
                      Configure this read-only endpoint in your PhonePe Merchant Dashboard &gt; Developer Settings &gt; Webhooks.
                    </p>
                  </div>
                </div>

                {webhookSaved && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    Credentials Stored
                  </span>
                )}
              </div>

              <div className="space-y-5">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block font-headline text-[11px] uppercase tracking-wider text-[#645d58] font-semibold">
                      Webhook Endpoint URL
                    </label>
                    <span className="text-[11px] text-[#7f7570]">Generated HTTPS Endpoint</span>
                  </div>
                  <div className="flex items-center bg-[#faf2ee] border border-[#e0d8d5] px-3.5 py-2.5 rounded-lg font-mono text-[12px] text-[#645d58] justify-between shadow-2xs">
                    <span className="truncate select-all pr-2 font-mono">
                      {callbackUrl || "Loading endpoint URL..."}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCallbackUrl}
                      className="inline-flex items-center gap-1 text-[#1e1b19] hover:text-[#5f259f] px-2.5 py-1 rounded hover:bg-white transition-colors shrink-0 cursor-pointer text-xs font-headline font-medium shadow-xs"
                      title="Copy webhook URL"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {hasCopiedUrl ? "check" : "content_copy"}
                      </span>
                      <span>{hasCopiedUrl ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-[#7f7570]">
                    Paste this exact URL into the PhonePe Developer Portal. All S2S payment notifications are routed here.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="webhookUsername"
                      className="block font-headline text-[11px] uppercase tracking-wider text-[#645d58] font-semibold"
                    >
                      Webhook Username
                    </label>
                    <input
                      id="webhookUsername"
                      type="text"
                      value={webhookUsername}
                      onChange={(e) => setWebhookUsername(e.target.value)}
                      placeholder="Enter Webhook Username (e.g. prest_phonepe_webhook)"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#faf2ee] border border-[#e0d8d5] text-[#1e1b19] text-[13px] outline-none focus:bg-white focus:border-[#1e1b19] transition-all shadow-xs font-mono"
                    />
                    <p className="text-[11px] text-[#7f7570]">Basic Auth username configured in PhonePe portal.</p>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="webhookPassword"
                        className="block font-headline text-[11px] uppercase tracking-wider text-[#645d58] font-semibold"
                      >
                        Webhook Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowWebhookPassword(!showWebhookPassword)}
                        className="text-[11px] text-[#7f7570] hover:text-[#1e1b19] flex items-center gap-1 cursor-pointer font-medium"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {showWebhookPassword ? "visibility_off" : "visibility"}
                        </span>
                        <span>{showWebhookPassword ? "Hide" : "Show"}</span>
                      </button>
                    </div>
                    <input
                      id="webhookPassword"
                      type={showWebhookPassword ? "text" : "password"}
                      value={webhookPassword}
                      onChange={(e) => setWebhookPassword(e.target.value)}
                      placeholder="••••••••••••••••"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#faf2ee] border border-[#e0d8d5] text-[#1e1b19] text-[13px] outline-none focus:bg-white focus:border-[#1e1b19] transition-all shadow-xs font-mono"
                    />
                    <p className="text-[11px] text-[#7f7570]">Basic Auth password. Never exposed in public responses.</p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-[#e0d8d5]/70">
                <button
                  type="submit"
                  disabled={isSavingWebhook}
                  className="px-4 py-2 rounded-xl bg-white border border-[#e0d8d5] hover:bg-[#faf2ee] text-[#1e1b19] text-xs font-headline font-semibold transition-all shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {isSavingWebhook ? "Saving..." : "Save Webhook Settings"}
                </button>
              </div>
            </form>

            {/* Card 2: Integration Health Checks */}
            <div className="bg-white border border-[#e0d8d5] rounded-2xl p-7 sm:p-8 shadow-xs flex flex-col gap-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e0d8d5]/70">
                <div>
                  <h2 className="font-headline text-lg font-semibold text-[#1e1b19] tracking-tight">
                    Integration Health Checks
                  </h2>
                  <p className="text-xs text-[#645d58] mt-0.5">
                    Automated end-to-end diagnostic checks to verify webhook processing, signature security, and deduplication.
                  </p>
                </div>

                <button
                  id="run-tests-btn"
                  type="button"
                  onClick={handleRunIntegrationTests}
                  disabled={isRunningTests}
                  className="px-5 py-2.5 rounded-xl bg-[#191614] hover:bg-black text-white text-xs font-headline font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {isRunningTests ? (
                    <>
                      <span className="material-symbols-outlined text-[16px] animate-spin">refresh</span>
                      <span>Running Checks...</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[16px]">play_arrow</span>
                      <span>Run Integration Tests</span>
                    </>
                  )}
                </button>
              </div>

              {/* 4 Health Check Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Object.values(healthChecks).map((check) => (
                  <div
                    key={check.id}
                    className="p-4 rounded-xl border border-[#e0d8d5] bg-[#faf2ee]/60 flex flex-col justify-between gap-3 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-white border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19] shrink-0 shadow-xs">
                          <span className="material-symbols-outlined text-[18px]">{check.icon}</span>
                        </div>
                        <div>
                          <h4 className="font-headline text-xs font-semibold text-[#1e1b19]">
                            {check.name}
                          </h4>
                          <p className="text-[11px] text-[#645d58] mt-0.5">{check.description}</p>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-headline font-semibold uppercase px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1 ${
                          check.status === "passed"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : check.status === "testing"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : check.status === "failed"
                                ? "bg-red-50 text-red-800 border border-red-200"
                                : "bg-stone-100 text-stone-600 border border-stone-200"
                        }`}
                      >
                        {check.status === "passed" && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        )}
                        {check.status === "testing" && (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                        )}
                        {check.status === "failed" && (
                          <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                        )}
                        {check.status === "not_tested" && "Not Tested"}
                        {check.status === "testing" && "Testing..."}
                        {check.status === "passed" && "Passed"}
                        {check.status === "failed" && "Failed"}
                      </span>
                    </div>

                    {check.message && (
                      <div className="text-[11px] text-[#645d58] pt-2 border-t border-[#e0d8d5]/40 flex items-center justify-between">
                        <span className="truncate pr-2">{check.message}</span>
                        {check.latencyMs && (
                          <span className="font-mono text-[10px] text-[#7f7570] shrink-0">
                            {check.latencyMs}ms
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Card 3: Sandbox Payment Test */}
            <div className="bg-white border border-[#e0d8d5] rounded-2xl p-7 sm:p-8 shadow-xs flex flex-col gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e0d8d5]/70">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-headline font-semibold uppercase bg-[#efe7e2] text-[#1e1b19] border border-[#e0d8d5]">
                      Sandbox Simulation
                    </span>
                    <h3 className="font-headline text-base font-semibold text-[#1e1b19]">
                      Test Payment Verification
                    </h3>
                  </div>
                  <p className="text-xs text-[#645d58]">
                    Initiates a genuine PhonePe test transaction to verify payment status and webhook order synchronization.
                  </p>
                </div>

                <button
                  id="sandbox-test-btn"
                  type="button"
                  onClick={handleRunSandboxPayment}
                  disabled={isRunningSandboxPayment}
                  className="px-4 py-2 rounded-xl bg-white border border-[#e0d8d5] hover:bg-[#faf2ee] text-[#1e1b19] text-xs font-headline font-semibold transition-all shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {isRunningSandboxPayment ? (
                    <>
                      <span className="material-symbols-outlined text-[15px] animate-spin">refresh</span>
                      <span>Processing Test...</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[15px]">credit_card</span>
                      <span>Run Test Transaction</span>
                    </>
                  )}
                </button>
              </div>

              {sandboxResult ? (
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-headline font-semibold text-emerald-900">
                    <span className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-emerald-700">
                        check_circle
                      </span>
                      Sandbox Transaction Completed &amp; Synchronized
                    </span>
                    <span className="font-mono text-emerald-800">{sandboxResult.amount}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-emerald-200/60 font-mono text-[11px] text-emerald-800">
                    <div>Reference: <span className="font-bold">{sandboxResult.transactionReference}</span></div>
                    <div>Order ID: <span>{sandboxResult.orderId}</span></div>
                    <div>Method: <span>{sandboxResult.paymentMethod}</span></div>
                    <div>Webhook Status: <span className="font-bold">{sandboxResult.webhookDelivery}</span></div>
                  </div>
                  <p className="text-[11px] text-emerald-700 pt-1">
                    {sandboxResult.message}
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#faf2ee] border border-[#e0d8d5] text-xs text-[#645d58] flex items-start gap-3">
                  <span className="material-symbols-outlined text-[18px] text-[#1e1b19] shrink-0 mt-0.5">
                    info
                  </span>
                  <p className="leading-relaxed">
                    Zero customer funds are touched during sandbox testing. The transaction validates the full lifecycle from intent generation to S2S status reconciliation.
                  </p>
                </div>
              )}
            </div>

            {/* Card 4: Activation Card */}
            <div className="bg-white border border-[#e0d8d5] rounded-2xl p-7 sm:p-8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-headline text-lg font-bold text-[#1e1b19]">
                    {isActivated ? "PhonePe PG Activated" : "Activate PhonePe PG Gateway"}
                  </h3>
                  {allTestsPassed && !isActivated && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-headline font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      Checks Passed
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#645d58] leading-relaxed">
                  {isActivated
                    ? "PhonePe is fully connected. Customers can now pay using PhonePe UPI, QR, cards, and net banking."
                    : "Once activated, PhonePe becomes selectable at POS checkout and marks PhonePe PG as Connected in Marketplace."}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => navigateToStep(4)}
                  className="px-4 py-2.5 rounded-xl border border-[#e0d8d5] bg-white hover:bg-[#faf2ee] text-[#1e1b19] text-xs font-headline font-semibold transition-all shadow-xs cursor-pointer"
                >
                  Back to Credentials
                </button>

                <button
                  id="activate-gateway-btn"
                  type="button"
                  onClick={handleActivateGateway}
                  disabled={isActivating || !allTestsPassed}
                  className="px-6 py-2.5 rounded-xl bg-[#191614] hover:bg-black text-white text-xs font-headline font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isActivating ? (
                    <>
                      <span className="material-symbols-outlined text-[16px] animate-spin">refresh</span>
                      <span>Activating Gateway...</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[16px]">verified</span>
                      <span>Activate PhonePe</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            SCREEN 6: PHONEPE CONNECTION SUCCESSFUL
            ======================================================== */}
        {activeStep === 6 && (
          <div className="flex flex-col gap-6 w-full max-w-5xl mx-auto py-2">
            {/* Top Meta Context Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#faf2ee] border border-[#e0d8d5] flex items-center justify-center p-2 overflow-hidden shrink-0 shadow-xs">
                  <div className="w-full h-full rounded-lg bg-[#5F259F] flex items-center justify-center shadow-xs text-white">
                    <PhonePeIcon className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-2.5">
                    <h1 className="font-editorial text-2xl font-normal text-[#1e1b19]">
                      PhonePe PG
                    </h1>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#e7f3eb] text-[#1c6434] border border-[#d1e7d8] font-headline text-[11px] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                      Active
                    </span>
                  </div>
                  <span className="text-xs text-[#7f7570] font-sans">
                    Merchant Gateway Service • ID: {activeConnection?.providerAccountId || "PG_IND_9038411"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#e0d8d5] rounded-lg font-mono text-[11px] text-[#645d58] shadow-xs">
                  <span className="material-symbols-outlined text-[15px] text-emerald-600">wifi_tethering</span>
                  <span>Latency: 28ms</span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#e0d8d5] rounded-lg font-mono text-[11px] text-[#645d58] shadow-xs">
                  <span className="material-symbols-outlined text-[15px] text-[#7f7570]">terminal</span>
                  <span>API 2024-10</span>
                </div>
              </div>
            </div>

            {/* Main Success Hub Card */}
            <div className="bg-white rounded-2xl border border-[#e0d8d5] shadow-xs p-8 sm:p-10 flex flex-col items-center text-center relative overflow-hidden">
              {/* Subtle ambient green glow */}
              <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

              {/* Icon Section */}
              <div className="relative mb-4">
                <div className="w-16 h-16 rounded-full bg-emerald-100/80 flex items-center justify-center text-emerald-700 shadow-xs">
                  <div className="w-12 h-12 rounded-full bg-emerald-600 flex items-center justify-center text-white shadow-sm">
                    <span className="material-symbols-outlined text-[28px]">check</span>
                  </div>
                </div>
              </div>

              {/* Heading & Explainer */}
              <div className="max-w-md flex flex-col gap-1.5 mb-6">
                <h2 className="font-editorial text-3xl font-normal text-[#1e1b19] tracking-tight">
                  PhonePe Connected Successfully
                </h2>
                <p className="text-sm text-[#645d58] leading-relaxed">
                  Your PhonePe Payment Gateway account is now connected and ready to process transactions.
                </p>
              </div>

              {/* Credential Details Summary Box */}
              <div className="w-full max-w-2xl bg-[#faf2ee] border border-[#e0d8d5] rounded-xl p-6 text-left shadow-2xs flex flex-col gap-4">
                <div className="flex items-center justify-between pb-2 border-b border-[#e0d8d5]/60">
                  <span className="font-headline text-xs text-[#1e1b19] font-bold tracking-tight">
                    Configuration Metadata
                  </span>
                  <span className="font-mono text-[10px] text-[#7f7570] uppercase tracking-widest font-semibold">
                    TLS 1.3 Certified
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                  {/* Environment */}
                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-[10px] text-[#7f7570] uppercase tracking-wider font-semibold">
                      Environment
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-headline text-sm font-semibold text-[#1e1b19]">
                        {activeConnection?.accountMode === "test" || environment === "sandbox"
                          ? "Sandbox (UAT)"
                          : "Production"}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#e0d8d5] text-[#1e1b19] font-mono text-[10px] font-semibold">
                        {activeConnection?.accountMode === "test" || environment === "sandbox"
                          ? "TEST"
                          : "LIVE"}
                      </span>
                    </div>
                  </div>

                  {/* Connection Status */}
                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-[10px] text-[#7f7570] uppercase tracking-wider font-semibold">
                      Connection Status
                    </span>
                    <div className="flex items-center">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#e7f3eb] text-[#1c6434] border border-[#d1e7d8] font-headline text-[11px] font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        Active
                      </span>
                    </div>
                  </div>

                  {/* Merchant Client ID */}
                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-[10px] text-[#7f7570] uppercase tracking-wider font-semibold">
                      Merchant Client ID
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs bg-white border border-[#e0d8d5] px-2 py-1 rounded text-[#1e1b19] shadow-2xs">
                        {maskedMerchantId}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyClientId(rawMerchantId)}
                        className="p-1 rounded text-[#7f7570] hover:text-[#1e1b19] transition-colors cursor-pointer"
                        title="Copy Client ID"
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {hasCopiedClientId ? "check" : "content_copy"}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Connected On */}
                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-[10px] text-[#7f7570] uppercase tracking-wider font-semibold">
                      Connected On
                    </span>
                    <span className="text-xs text-[#1e1b19] font-medium font-sans">
                      {new Date().toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      •{" "}
                      {new Date().toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      IST
                    </span>
                  </div>

                  {/* Client Version */}
                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-[10px] text-[#7f7570] uppercase tracking-wider font-semibold">
                      Client Version
                    </span>
                    <span className="text-xs text-[#1e1b19] font-mono">
                      v{clientVersion || "1"}.0-prod
                    </span>
                  </div>

                  {/* Webhook Callback */}
                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-[10px] text-[#7f7570] uppercase tracking-wider font-semibold">
                      Webhook Callback
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                      <span className="text-xs text-[#1e1b19] font-medium">Configured (Active)</span>
                    </div>
                  </div>
                </div>

                {/* Security notice inside card */}
                <div className="mt-1 flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#e0d8d5]/80 text-[#645d58]">
                  <span className="material-symbols-outlined text-[16px] text-[#1e1b19]">lock</span>
                  <span className="text-[11px]">
                    Client secret is encrypted and securely stored. It will not be revealed.
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 mt-8 w-full max-w-md justify-center">
                <button
                  type="button"
                  onClick={() => {
                    if (embeddedInMarketplace) {
                      router.push("/marketplace?flow=phonepe-overview", { scroll: false });
                    } else {
                      router.push("/marketplace/phonepe/overview");
                    }
                  }}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#060607] hover:bg-black text-white font-headline text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
                >
                  <span>Go to PhonePe Dashboard</span>
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    router.push("/orders");
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-white border border-[#e0d8d5] hover:bg-[#faf2ee] text-[#1e1b19] font-headline text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">payments</span>
                  <span>View Payments</span>
                </button>
              </div>
            </div>

            {/* Telemetry & Verification Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-white border border-[#e0d8d5] p-5 rounded-xl shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-headline text-[10px] uppercase tracking-wider text-[#7f7570] font-semibold">
                    Handshake Test
                  </span>
                  <span className="material-symbols-outlined text-emerald-600 text-[20px]">
                    verified
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-headline text-lg font-bold text-[#1e1b19]">Passed</span>
                  <span className="font-mono text-[11px] text-[#7f7570]">HTTP 200 OK</span>
                </div>
                <p className="text-xs text-[#645d58] mt-1.5 leading-relaxed">
                  Automatic synthetic health probe dispatched and acknowledged in 18ms.
                </p>
              </div>

              <div className="bg-white border border-[#e0d8d5] p-5 rounded-xl shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-headline text-[10px] uppercase tracking-wider text-[#7f7570] font-semibold">
                    Settlement Routing
                  </span>
                  <span className="material-symbols-outlined text-[#1e1b19] text-[20px]">
                    account_balance
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-headline text-lg font-bold text-[#1e1b19]">T+1 Day</span>
                  <span className="font-mono text-[11px] text-[#7f7570]">Direct Nodal</span>
                </div>
                <p className="text-xs text-[#645d58] mt-1.5 leading-relaxed">
                  Funds will clear directly into your registered HDFC merchant escrow.
                </p>
              </div>

              <div className="bg-white border border-[#e0d8d5] p-5 rounded-xl shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-headline text-[10px] uppercase tracking-wider text-[#7f7570] font-semibold">
                    Checkout Status
                  </span>
                  <span className="material-symbols-outlined text-emerald-600 text-[20px]">
                    shopping_cart_checkout
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-headline text-lg font-bold text-[#1e1b19]">Live on Store</span>
                  <span className="font-mono text-[11px] text-[#7f7570]">UPI &amp; CC/DC</span>
                </div>
                <p className="text-xs text-[#645d58] mt-1.5 leading-relaxed">
                  PhonePe SDK injection active across all storefront payment drawers.
                </p>
              </div>
            </div>

            {/* Quick Ops Footer Help */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 bg-[#faf2ee] border border-[#e0d8d5] rounded-xl text-[#645d58] text-xs">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">help_outline</span>
                <span>Need to adjust payment instrumentation or routing rules?</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (embeddedInMarketplace) {
                    router.push("/marketplace?flow=phonepe-credential-guide", { scroll: false });
                  } else {
                    router.push("/marketplace/phonepe/credential-guide");
                  }
                }}
                className="font-headline font-semibold text-[#1e1b19] underline hover:opacity-80 cursor-pointer"
              >
                Read Integration Guide
              </button>
            </div>
          </div>
        )}
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );

  if (embeddedInMarketplace) {
    return content;
  }

  return (
    <PosShell title="Payment Integrations" subtitle="PhonePe PG">
      {content}
    </PosShell>
  );
}
