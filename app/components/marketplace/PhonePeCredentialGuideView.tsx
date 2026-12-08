"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PosShell } from "../PosShell";
import { Toast, type ToastMessage } from "../Toast";

interface PhonePeCredentialGuideViewProps {
  embeddedInMarketplace?: boolean;
  onBackToPayments?: () => void;
  onProceedToConnect?: () => void;
}

export function PhonePeCredentialGuideView({
  embeddedInMarketplace = false,
  onBackToPayments,
  onProceedToConnect,
}: PhonePeCredentialGuideViewProps) {
  const router = useRouter();

  // Toast state
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = (
    message: string,
    type: "success" | "error" | "info" | "warning" = "info",
    subtext?: string
  ) => {
    setToast({ message, type, subtext });
  };

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setCopiedId(id);
        showToast("Copied to clipboard", "success", text);
        setTimeout(() => setCopiedId(null), 2000);
      }
    } catch {
      showToast("Failed to copy", "error");
    }
  };

  const handleBackNavigation = () => {
    if (onBackToPayments) {
      onBackToPayments();
    } else if (embeddedInMarketplace) {
      router.push("/marketplace?flow=phonepe-onboarding&step=2", { scroll: false });
    } else {
      router.push("/marketplace/phonepe/onboarding");
    }
  };

  const handleProceedNavigation = () => {
    if (onProceedToConnect) {
      onProceedToConnect();
    } else if (embeddedInMarketplace) {
      router.push("/marketplace?flow=phonepe-onboarding&step=4", { scroll: false });
    } else {
      router.push("/marketplace/phonepe/api-keys");
    }
  };

  const content = (
    <div className="w-full bg-[#faf7f4] min-h-screen px-4 sm:px-8 pb-16 font-sans selection:bg-[#060607] selection:text-white text-[#1e1b19]">
      <div className="max-w-5xl mx-auto pt-6 flex flex-col gap-6">
        {/* Top Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBackNavigation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#e0d8d5]/70 hover:bg-[#faf2ee] text-[#1e1b19] font-medium text-xs transition-colors shadow-2xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Back to PhonePe PG</span>
            </button>
            <span className="w-1.5 h-1.5 rounded-full bg-[#e0d8d5]" />
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#faf2ee] border border-[#e0d8d5]/60 text-[#645d58] text-[11px] font-medium">
              <span className="material-symbols-outlined text-[14px]">school</span>
              <span>Developer &amp; Integration Guide</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-[#e0d8d5]/70 text-[#1e1b19] hover:bg-[#faf2ee] text-xs font-medium transition-colors shadow-2xs"
              href="https://business.phonepe.com/dashboard/developer-settings/api-keys"
              rel="noopener noreferrer"
              target="_blank"
            >
              <span className="material-symbols-outlined text-[16px]">open_in_new</span>
              <span>Open PhonePe Console</span>
            </a>
          </div>
        </div>

        {/* Title & Hero Description */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-[#e0d8d5]/50">
          <div>
            <div className="flex items-center gap-2 text-[#645d58] text-[11px] font-semibold tracking-wider uppercase mb-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-[#060607]" />
              <span>Financial Services &amp; POS</span>
              <span>•</span>
              <span className="text-[#1e1b19] font-bold">API Integration Guide</span>
            </div>
            <h1 className="font-editorial text-4xl sm:text-5xl text-[#1e1b19] tracking-tight font-normal leading-tight">
              Where to Find Your PhonePe API Credentials
            </h1>
            <p className="font-sans text-sm sm:text-[15px] text-[#645d58] mt-2 max-w-2xl leading-relaxed">
              Follow these simple steps in your PhonePe Business Dashboard to retrieve your Client ID, Client Version, and Client Secret to connect your restaurant billing and POS.
            </p>
          </div>

          {/* Live Checklist summary pill */}
          <div className="bg-white border border-[#e0d8d5]/70 rounded-2xl p-4 shadow-xs shrink-0 self-start md:self-auto min-w-[210px]">
            <div className="flex items-center justify-between mb-2">
              <span className="font-headline text-[10px] text-[#7f7570] uppercase tracking-wider font-semibold">
                Required Keys
              </span>
              <span className="font-mono text-[11px] font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                3 Parameters
              </span>
            </div>
            <div className="space-y-1.5 text-xs text-[#1e1b19]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-700 text-[15px]">check_circle</span>
                <span className="font-medium">Client ID</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-700 text-[15px]">check_circle</span>
                <span className="font-medium">Client Version</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-700 text-[15px]">check_circle</span>
                <span className="font-medium">Client Secret</span>
              </div>
            </div>
          </div>
        </div>

        {/* Security Badge: Prest Regulatory & Trust Notice */}
        <div className="relative overflow-hidden bg-white border border-[#e0d8d5]/70 rounded-2xl shadow-xs p-5 flex items-start gap-4">
          <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#060607]" />
          <div className="w-10 h-10 rounded-xl bg-[#faf2ee] border border-[#e0d8d5]/50 flex items-center justify-center shrink-0 text-[#060607] mt-0.5 shadow-2xs">
            <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>
              shield
            </span>
          </div>
          <div className="flex-1 pr-2">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h2 className="font-headline text-sm font-semibold text-[#1e1b19] tracking-tight">
                Restaurant Data &amp; Credential Protection
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#efe7e2] border border-[#e0d8d5]/60 text-[#1e1b19] text-[10px] font-semibold uppercase tracking-wider font-headline">
                Zero-Trust Protocol
              </span>
            </div>
            <p className="text-xs text-[#645d58] leading-relaxed">
              Prest connects directly via official API keys. Your banking passwords, OTPs, or merchant settlement accounts are never requested or shared. All credentials are encrypted inside your dedicated venue partition.
            </p>
          </div>
        </div>

        {/* Step-by-Step Flow Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Step 1: Open PhonePe Business Dashboard */}
          <div className="bg-white border border-[#e0d8d5]/70 rounded-2xl p-6 shadow-xs flex flex-col justify-between hover:border-[#7f7570] transition-all">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#060607] text-white font-headline text-xs font-semibold flex items-center justify-center shadow-xs">
                    1
                  </div>
                  <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                    Open PhonePe Business Dashboard
                  </h3>
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-[#faf2ee] border border-[#e0d8d5]/60 text-[#645d58]">
                  Portal
                </span>
              </div>
              <p className="text-xs text-[#645d58] mb-4 leading-relaxed">
                Navigate to the official merchant portal (<strong className="text-[#1e1b19] font-mono text-[11px]">business.phonepe.com</strong>) and log in with your registered restaurant admin credentials.
              </p>
            </div>

            <div className="bg-[#faf2ee] border border-[#e0d8d5]/50 rounded-xl p-3.5 mt-2">
              <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-[#e0d8d5]/60 shadow-2xs">
                <div className="flex items-center gap-2 overflow-hidden">
                  <span className="material-symbols-outlined text-[16px] text-emerald-700">lock</span>
                  <span className="font-mono text-xs text-[#1e1b19] truncate">
                    https://business.phonepe.com/login
                  </span>
                </div>
                <a
                  className="text-[#645d58] hover:text-[#1e1b19] flex items-center p-0.5 rounded hover:bg-[#faf2ee] transition-colors"
                  href="https://business.phonepe.com"
                  rel="noopener noreferrer"
                  target="_blank"
                  title="Open PhonePe Business Portal"
                >
                  <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                </a>
              </div>
              <div className="flex items-center justify-between mt-2.5 pt-1 text-[11px] text-[#645d58] font-mono">
                <span>Production &amp; Sandbox Portal</span>
                <span className="text-emerald-700 font-medium flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  HTTPS Verified
                </span>
              </div>
            </div>
          </div>

          {/* Step 2: Navigate to Developer Settings */}
          <div className="bg-white border border-[#e0d8d5]/70 rounded-2xl p-6 shadow-xs flex flex-col justify-between hover:border-[#7f7570] transition-all">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#060607] text-white font-headline text-xs font-semibold flex items-center justify-center shadow-xs">
                    2
                  </div>
                  <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                    Navigate to Developer Settings
                  </h3>
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-[#faf2ee] border border-[#e0d8d5]/60 text-[#645d58]">
                  Sidebar
                </span>
              </div>
              <p className="text-xs text-[#645d58] mb-4 leading-relaxed">
                In your PhonePe portal left navigation menu, locate the developer options and click on <strong className="text-[#1e1b19] font-semibold">&quot;Developer Settings&quot;</strong>.
              </p>
            </div>

            <div className="bg-[#faf2ee] border border-[#e0d8d5]/50 rounded-xl p-2.5 mt-2">
              <div className="bg-white border border-[#e0d8d5]/50 rounded-lg p-2 space-y-1 text-xs">
                <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded text-[#7f7570] opacity-60">
                  <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                  <span>Settlements &amp; Reports</span>
                </div>
                <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded text-[#7f7570] opacity-60">
                  <span className="material-symbols-outlined text-[16px]">qr_code_2</span>
                  <span>Store QR Codes</span>
                </div>
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#ebe1da]/80 border border-[#e0d8d5]/70 text-[#1e1b19] font-semibold">
                  <div className="flex items-center gap-2 text-[#060607]">
                    <span className="material-symbols-outlined text-[17px]">terminal</span>
                    <span className="font-headline text-[12px]">Developer Settings</span>
                  </div>
                  <span className="material-symbols-outlined text-[15px] text-[#060607]">arrow_forward</span>
                </div>
                <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded text-[#7f7570] opacity-60">
                  <span className="material-symbols-outlined text-[16px]">menu_book</span>
                  <span>API Documentation</span>
                </div>
              </div>
            </div>
          </div>

          {/* Step 3: Select 'API Keys' Tab */}
          <div className="bg-white border border-[#e0d8d5]/70 rounded-2xl p-6 shadow-xs flex flex-col justify-between hover:border-[#7f7570] transition-all">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#060607] text-white font-headline text-xs font-semibold flex items-center justify-center shadow-xs">
                    3
                  </div>
                  <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                    Select &quot;API Keys&quot; Tab
                  </h3>
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-[#faf2ee] border border-[#e0d8d5]/60 text-[#645d58]">
                  Top Tab
                </span>
              </div>
              <p className="text-xs text-[#645d58] mb-4 leading-relaxed">
                Inside Developer Settings, click the <strong className="text-[#1e1b19] font-semibold">&quot;API Keys&quot;</strong> tab on the top menu to view your active test or production credentials.
              </p>
            </div>

            <div className="bg-[#faf2ee] border border-[#e0d8d5]/50 rounded-xl p-3.5 mt-2 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 bg-white p-1.5 rounded-lg border border-[#e0d8d5]/50">
                <div className="flex items-center gap-2 px-3 py-1 rounded-md bg-[#060607] text-white font-headline text-[12px] font-medium shadow-xs">
                  <span className="material-symbols-outlined text-[15px]">key</span>
                  <span>API Keys</span>
                </div>
                <div className="flex items-center gap-2 px-3 py-1 text-[#645d58] text-[12px] opacity-70">
                  <span className="material-symbols-outlined text-[15px]">webhook</span>
                  <span>Webhooks</span>
                </div>
                <div className="flex items-center gap-2 px-3 py-1 text-[#645d58] text-[12px] opacity-70">
                  <span className="material-symbols-outlined text-[15px]">history</span>
                  <span>Key History</span>
                </div>
              </div>
              <span className="text-[11px] text-[#645d58] font-mono px-1">
                Active tab displays generated credentials matrix with instant copy buttons.
              </span>
            </div>
          </div>

          {/* Step 4: Copy Required Credentials */}
          <div className="bg-white border border-[#e0d8d5]/70 rounded-2xl p-6 shadow-xs flex flex-col justify-between hover:border-[#7f7570] transition-all">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#060607] text-white font-headline text-xs font-semibold flex items-center justify-center shadow-xs">
                    4
                  </div>
                  <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                    Copy Required Credentials
                  </h3>
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-[#ebe1da] border border-[#e0d8d5]/60 text-[#1e1b19] font-semibold">
                  Exact Match
                </span>
              </div>
              <p className="text-xs text-[#645d58] mb-4 leading-relaxed">
                You will extract the three designated credentials from the credentials table. Keep them ready to paste into Prest:
              </p>
            </div>

            <div className="space-y-2 bg-[#faf2ee] border border-[#e0d8d5]/50 rounded-xl p-3 mt-2 text-xs">
              <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded border border-[#e0d8d5]/40">
                <span className="font-medium text-[#1e1b19]">Client ID</span>
                <span className="font-mono text-[11px] text-[#645d58] bg-[#faf2ee] px-1.5 py-0.5 rounded">
                  M... alphanumeric token
                </span>
              </div>
              <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded border border-[#e0d8d5]/40">
                <span className="font-medium text-[#1e1b19]">Client Version</span>
                <span className="font-mono text-[11px] text-[#645d58] bg-[#faf2ee] px-1.5 py-0.5 rounded">
                  Integer (default: 1)
                </span>
              </div>
              <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded border border-[#e0d8d5]/40">
                <span className="font-medium text-[#1e1b19]">Client Secret</span>
                <span className="font-mono text-[11px] text-[#645d58] bg-[#faf2ee] px-1.5 py-0.5 rounded">
                  Base64 cryptographic key
                </span>
              </div>
            </div>
          </div>

          {/* Full Width PhonePe Credentials Table Illustration */}
          <div className="md:col-span-2 bg-white border border-[#e0d8d5]/70 rounded-2xl p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-4 border-b border-[#e0d8d5]/40">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#faf2ee] border border-[#e0d8d5]/60 flex items-center justify-center text-[#1e1b19] font-headline text-xs font-bold">
                  <span className="material-symbols-outlined text-[18px]">table_chart</span>
                </div>
                <div>
                  <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                    PhonePe Portal Credentials Table
                  </h3>
                  <p className="text-xs text-[#645d58]">Visual layout matching your PhonePe Business portal</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#faf2ee] border border-[#e0d8d5]/60 text-[#1e1b19]">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                Sandbox &amp; Production Matrix
              </span>
            </div>

            <div className="bg-[#faf2ee] border border-[#e0d8d5]/50 rounded-xl p-4 overflow-x-auto">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#e0d8d5]/40 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-headline font-semibold text-[#1e1b19]">
                    Test &amp; Production Credentials
                  </span>
                  <span className="text-[#645d58]">• Use credentials corresponding to your POS environment</span>
                </div>
                <span className="font-mono text-[11px] text-[#645d58] bg-white px-2 py-0.5 rounded border border-[#e0d8d5]/50">
                  PhonePe v2.4
                </span>
              </div>

              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-white text-[#645d58] font-headline text-[11px] uppercase tracking-wider border border-[#e0d8d5]/50">
                    <th className="py-2.5 px-3 rounded-l-lg">Status</th>
                    <th className="py-2.5 px-3">Generated On</th>
                    <th className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-1 text-[#1e1b19] font-semibold">
                        Client ID
                        <span className="material-symbols-outlined text-[14px] text-emerald-700">check_circle</span>
                      </span>
                    </th>
                    <th className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-1 text-[#1e1b19] font-semibold">
                        Client Version
                        <span className="material-symbols-outlined text-[14px] text-emerald-700">check_circle</span>
                      </span>
                    </th>
                    <th className="py-2.5 px-3 rounded-r-lg">
                      <span className="inline-flex items-center gap-1 text-[#1e1b19] font-semibold">
                        Client Secret
                        <span className="material-symbols-outlined text-[14px] text-emerald-700">check_circle</span>
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e0d8d5]/30 font-mono text-[12px]">
                  <tr className="bg-white/70 hover:bg-white transition-colors">
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-sans font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        Active
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#645d58] font-sans">Oct 14, 2026</td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-2 bg-[#faf2ee] px-2.5 py-1 rounded border border-[#e0d8d5]/60">
                        <span className="text-[#1e1b19] font-medium" id="key-client-id">
                          M23JSP00CDSTV_2609231300
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy("clientId", "M23JSP00CDSTV_2609231300")}
                          className="text-[#645d58] hover:text-[#1e1b19] flex items-center cursor-pointer"
                          title="Copy Client ID"
                        >
                          <span className="material-symbols-outlined text-[15px]">
                            {copiedId === "clientId" ? "check" : "content_copy"}
                          </span>
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-2 bg-[#faf2ee] px-2.5 py-1 rounded border border-[#e0d8d5]/60">
                        <span className="text-[#1e1b19] font-semibold" id="key-client-ver">
                          1
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy("clientVer", "1")}
                          className="text-[#645d58] hover:text-[#1e1b19] flex items-center cursor-pointer"
                          title="Copy Client Version"
                        >
                          <span className="material-symbols-outlined text-[15px]">
                            {copiedId === "clientVer" ? "check" : "content_copy"}
                          </span>
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-2 bg-[#faf2ee] px-2.5 py-1 rounded border border-[#e0d8d5]/60 max-w-[240px]">
                        <span className="text-[#1e1b19] truncate" id="key-client-sec">
                          YTdmYmY1M2MtN2Y3Yi00OGI2LTI...
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy("clientSec", "YTdmYmY1M2MtN2Y3Yi00OGI2LTI...")}
                          className="text-[#645d58] hover:text-[#1e1b19] flex items-center shrink-0 cursor-pointer"
                          title="Copy Client Secret"
                        >
                          <span className="material-symbols-outlined text-[15px]">
                            {copiedId === "clientSec" ? "check" : "content_copy"}
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-3 border-t border-[#e0d8d5]/40">
                <div className="flex items-start gap-2.5 bg-white p-2.5 rounded-lg border border-[#e0d8d5]/40">
                  <span className="w-5 h-5 rounded-full bg-[#060607] text-white font-headline text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    A
                  </span>
                  <div>
                    <span className="font-headline text-xs font-semibold text-[#1e1b19] block">
                      Merchant / Client ID
                    </span>
                    <span className="text-[11px] text-[#645d58]">
                      Starts with <code className="bg-[#faf2ee] px-1 py-0.5 rounded text-[#1e1b19] font-mono text-[10px]">M...</code> alphanumeric sequence
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 bg-white p-2.5 rounded-lg border border-[#e0d8d5]/40">
                  <span className="w-5 h-5 rounded-full bg-[#060607] text-white font-headline text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    B
                  </span>
                  <div>
                    <span className="font-headline text-xs font-semibold text-[#1e1b19] block">
                      Client Version
                    </span>
                    <span className="text-[11px] text-[#645d58]">
                      Single numeric integer, usually <code className="bg-[#faf2ee] px-1 py-0.5 rounded text-[#1e1b19] font-mono text-[10px]">1</code>
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 bg-white p-2.5 rounded-lg border border-[#e0d8d5]/40">
                  <span className="w-5 h-5 rounded-full bg-[#060607] text-white font-headline text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    C
                  </span>
                  <div>
                    <span className="font-headline text-xs font-semibold text-[#1e1b19] block">
                      Client Secret
                    </span>
                    <span className="text-[11px] text-[#645d58]">
                      Secure cryptographic Base64 string for POS signing
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 5: Return to Prest & Connect */}
          <div className="md:col-span-2 bg-white border border-[#e0d8d5]/70 rounded-2xl p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-full bg-[#060607] text-white font-headline text-xs font-semibold flex items-center justify-center shadow-xs">
                  5
                </div>
                <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
                  Return to Prest &amp; Connect
                </h3>
              </div>
              <span className="font-headline text-[11px] px-2.5 py-0.5 rounded-full bg-[#060607] text-white font-medium">
                Final Step
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center bg-[#faf2ee] border border-[#e0d8d5]/50 p-5 rounded-xl">
              <div className="md:col-span-2 space-y-1.5">
                <h4 className="font-headline text-sm font-semibold text-[#1e1b19]">
                  Ready to activate dining room &amp; online payments?
                </h4>
                <p className="text-xs text-[#645d58] leading-relaxed">
                  Once you have copied the three values, proceed to the installation credential form in Prest to complete binding. Prest will run a handshake test before enabling customer checkout.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 justify-end">
                <button
                  type="button"
                  onClick={handleProceedNavigation}
                  className="w-full py-2.5 px-4 bg-[#060607] hover:bg-black text-white rounded-xl text-xs font-semibold font-headline transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]">edit_document</span>
                  <span>Proceed to Connect Credentials</span>
                </button>
                <a
                  className="w-full py-2 px-3 bg-white hover:bg-[#faf2ee] border border-[#e0d8d5]/70 text-[#1e1b19] rounded-xl text-xs font-medium text-center transition-colors shadow-2xs"
                  href="https://developer.phonepe.com/v1/docs"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View Integration Documentation
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Restaurant FAQ Section */}
        <div className="bg-white border border-[#e0d8d5]/70 rounded-2xl p-6 shadow-xs">
          <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-[#e0d8d5]/40">
            <span className="material-symbols-outlined text-[20px] text-[#1e1b19]">help_outline</span>
            <h3 className="font-headline text-sm font-semibold text-[#1e1b19]">
              Frequently Asked Questions for Restaurant Operators
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#faf2ee] border border-[#e0d8d5]/50 p-4 rounded-xl flex flex-col justify-between">
              <div>
                <h4 className="font-headline text-xs font-semibold text-[#1e1b19] mb-1.5">
                  Where do I find production vs test credentials?
                </h4>
                <p className="text-xs text-[#645d58] leading-relaxed">
                  In your PhonePe Business portal, toggle between &quot;Test Mode&quot; and &quot;Live Mode&quot; on the left-hand navigation. Live keys are generated without demo prefixes.
                </p>
              </div>
              <span className="text-[10px] font-mono text-[#7f7570] mt-3 pt-2 border-t border-[#e0d8d5]/40">
                PhonePe Environment
              </span>
            </div>

            <div className="bg-[#faf2ee] border border-[#e0d8d5]/50 p-4 rounded-xl flex flex-col justify-between">
              <div>
                <h4 className="font-headline text-xs font-semibold text-[#1e1b19] mb-1.5">
                  Can my cashier or floor manager access these keys?
                </h4>
                <p className="text-xs text-[#645d58] leading-relaxed">
                  No. Prest enforces role-based access. Only authorized Venue Administrators with Settings permissions can inspect or modify payment credentials.
                </p>
              </div>
              <span className="text-[10px] font-mono text-[#7f7570] mt-3 pt-2 border-t border-[#e0d8d5]/40">
                Role Permissions
              </span>
            </div>

            <div className="bg-[#faf2ee] border border-[#e0d8d5]/50 p-4 rounded-xl flex flex-col justify-between">
              <div>
                <h4 className="font-headline text-xs font-semibold text-[#1e1b19] mb-1.5">
                  Will this interrupt existing POS dining room orders?
                </h4>
                <p className="text-xs text-[#645d58] leading-relaxed">
                  Zero downtime. Active open table tabs, KOT printing, and terminal orders continue without interruption. Live transactions switch immediately upon key verification.
                </p>
              </div>
              <span className="text-[10px] font-mono text-[#7f7570] mt-3 pt-2 border-t border-[#e0d8d5]/40">
                Zero Downtime
              </span>
            </div>
          </div>
        </div>

        {/* Footer Navigation Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 pb-6 border-t border-[#e0d8d5]/50">
          <button
            type="button"
            onClick={handleBackNavigation}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#645d58] hover:text-[#1e1b19] transition-colors cursor-pointer self-start sm:self-auto"
          >
            <span className="material-symbols-outlined text-[17px]">arrow_back</span>
            <span>Back to Payment Gateways</span>
          </button>

          <div className="flex items-center gap-3">
            <a
              className="text-xs text-[#645d58] hover:text-[#1e1b19] font-medium inline-flex items-center gap-1"
              href="https://developer.phonepe.com"
              rel="noopener noreferrer"
              target="_blank"
            >
              <span>PhonePe Docs</span>
              <span className="material-symbols-outlined text-[14px]">open_in_new</span>
            </a>
            <button
              type="button"
              onClick={handleProceedNavigation}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#060607] hover:bg-black text-white text-xs font-semibold font-headline transition-colors shadow-xs cursor-pointer"
            >
              <span>Proceed to Credentials Input</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>
        </div>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );

  if (embeddedInMarketplace) {
    return content;
  }

  return (
    <PosShell title="Payment Integrations" subtitle="PhonePe PG Credential Guide">
      {content}
    </PosShell>
  );
}

