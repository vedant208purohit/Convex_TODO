"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { PosShell } from "../PosShell";
import { PhonePeIcon } from "./MarketplaceCard";
import { Toast, type ToastMessage } from "../Toast";

interface PhonePeIntegrationViewProps {
  embeddedInMarketplace?: boolean;
  onBackToMarketplace?: () => void;
  onConnect?: () => void;
  onViewSuccess?: () => void;
}

export function PhonePeIntegrationView({
  embeddedInMarketplace = false,
  onBackToMarketplace,
  onConnect,
  onViewSuccess,
}: PhonePeIntegrationViewProps) {
  const router = useRouter();

  // Query backend connection state for PhonePe
  const connections = useQuery(api.paymentGateways.listConnections, {
    provider: "phonepe",
  });

  const activeConnection = connections?.find(
    (c: any) => c.status === "connected"
  );
  const isConnected = Boolean(activeConnection);

  // Toast state
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (
    message: string,
    type: "success" | "error" | "info" | "warning" = "info",
    subtext?: string
  ) => {
    setToast({ message, type, subtext });
  };

  const handleConnectClick = () => {
    if (isConnected) {
      if (onViewSuccess) {
        onViewSuccess();
      } else {
        router.push("/marketplace?flow=phonepe-overview", { scroll: false });
      }
    } else {
      if (onConnect) {
        onConnect();
      } else {
        router.push("/marketplace?flow=phonepe-onboarding&step=2", { scroll: false });
      }
    }
  };

  const content = (
    <div className="w-full bg-[#fff8f5] min-h-screen px-4 sm:px-8 pb-10">
      <div className="flex flex-col w-full max-w-5xl mx-auto space-y-6 py-6">
        {/* Header / Navigation context */}
        <div className="flex flex-col space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-[#7f7570]">
            {onBackToMarketplace ? (
              <button
                type="button"
                onClick={onBackToMarketplace}
                className="hover:text-[#1e1b19] cursor-pointer transition-colors"
              >
                Marketplace
              </button>
            ) : (
              <Link
                href="/marketplace"
                className="hover:text-[#1e1b19] cursor-pointer transition-colors"
              >
                Marketplace
              </Link>
            )}
            <span className="text-[#c8c6ca]">/</span>
            {onBackToMarketplace ? (
              <button
                type="button"
                onClick={onBackToMarketplace}
                className="hover:text-[#1e1b19] cursor-pointer transition-colors"
              >
                Payments
              </button>
            ) : (
              <Link
                href="/marketplace?category=Payments"
                className="hover:text-[#1e1b19] cursor-pointer transition-colors"
              >
                Payments
              </Link>
            )}
            <span className="text-[#c8c6ca]">/</span>
            <span className="text-[#1e1b19] font-medium">PhonePe PG</span>
          </div>

          <div className="flex flex-col pt-2">
            <span className="text-[11px] font-semibold tracking-wider text-[#7f7570] uppercase">
              FINANCIAL SERVICES &amp; POS
            </span>
            <h1 className="font-serif-editorial text-[34px] font-normal text-[#1e1b19] tracking-tight leading-tight mt-0.5">
              PhonePe PG
            </h1>
            <p className="text-[13px] text-[#645d58] mt-1 max-w-2xl leading-relaxed">
              Connect your PhonePe Payment Gateway account to manage your payment activity from Marketplace.
            </p>
          </div>
        </div>

        {/* Primary Integration Surface Card */}
        <div className="bg-white rounded-xl border border-[#e0d8d5] shadow-xs overflow-hidden">
          <div className="p-6 sm:p-8 flex flex-col space-y-6">
            {/* Top Integration Info Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start md:items-center gap-4">
                <div className="w-14 h-14 rounded-xl bg-[#faf2ee] border border-[#e0d8d5] flex items-center justify-center p-2 overflow-hidden shrink-0">
                  <div className="w-full h-full rounded-lg bg-[#5F259F] flex items-center justify-center shadow-xs text-white">
                    <PhonePeIcon className="w-7 h-7 text-white" />
                  </div>
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="font-serif-editorial text-2xl font-normal text-[#1e1b19] leading-tight">
                      PhonePe
                    </h2>
                    <span className="bg-[#faf2ee] text-[#47464a] border border-[#e0d8d5] font-display text-[10px] font-medium px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                      Payments
                    </span>
                    {isConnected ? (
                      <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-medium px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Connected
                      </span>
                    ) : (
                      <span className="bg-[#faf2ee] text-[#645d58] border border-[#e0d8d5] text-[11px] font-medium px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#7f7570]" />
                        Not Connected
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#7f7570] mt-1 font-normal">
                    Payment Gateway by PhonePe Pvt Ltd
                  </p>
                </div>
              </div>

              {/* Quick Action Trigger Group */}
              <div className="flex items-center gap-2.5 pt-2 md:pt-0 shrink-0">
                <a
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#e0d8d5] bg-[#faf2ee] text-[#1e1b19] hover:bg-[#ebe1da] text-xs font-medium transition-all"
                  href="https://developer.phonepe.com/v1/docs"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>View Documentation</span>
                  <span className="material-symbols-outlined text-[15px] text-[#7f7570]">
                    open_in_new
                  </span>
                </a>
                <button
                  id="connect-btn"
                  type="button"
                  onClick={handleConnectClick}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#060607] text-white hover:bg-black/90 text-xs font-medium transition-all shadow-xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {isConnected ? "visibility" : "add_link"}
                  </span>
                  <span>{isConnected ? "Manage PhonePe" : "Connect PhonePe"}</span>
                </button>
              </div>
            </div>

            {/* Description Block */}
            <div className="bg-[#faf2ee]/80 rounded-lg p-4 border border-[#e0d8d5]/70">
              <p className="text-[13px] text-[#1e1b19] leading-relaxed">
                Accept payments across UPI, Credit/Debit cards, Net Banking, and PhonePe Wallet. Direct settlement into your bank account with PhonePe&apos;s high success rate payment infrastructure.
              </p>
            </div>

            {/* Key Capabilities & Verification Modules */}
            <div className="flex flex-col space-y-3">
              <span className="text-[11px] font-medium text-[#7f7570] uppercase tracking-wider">
                Supported Core Capabilities
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="flex items-center gap-3 p-3.5 bg-[#faf2ee] border border-[#e0d8d5]/80 rounded-lg">
                  <div className="w-8 h-8 rounded-lg bg-white border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19] shadow-xs">
                    <span className="material-symbols-outlined text-[18px]">
                      qr_code_scanner
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-[#1e1b19] truncate">
                      Direct UPI Intent
                    </span>
                    <span className="text-[11px] text-[#7f7570]">
                      Instant app launch
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3.5 bg-[#faf2ee] border border-[#e0d8d5]/80 rounded-lg">
                  <div className="w-8 h-8 rounded-lg bg-white border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19] shadow-xs">
                    <span className="material-symbols-outlined text-[18px]">
                      qr_code_2
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-[#1e1b19] truncate">
                      Dynamic QR
                    </span>
                    <span className="text-[11px] text-[#7f7570]">
                      Desktop checkout
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3.5 bg-[#faf2ee] border border-[#e0d8d5]/80 rounded-lg">
                  <div className="w-8 h-8 rounded-lg bg-white border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19] shadow-xs">
                    <span className="material-symbols-outlined text-[18px]">
                      credit_card
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-[#1e1b19] truncate">
                      Card Tokenization
                    </span>
                    <span className="text-[11px] text-[#7f7570]">
                      RBI compliant vault
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3.5 bg-[#faf2ee] border border-[#e0d8d5]/80 rounded-lg">
                  <div className="w-8 h-8 rounded-lg bg-white border border-[#e0d8d5] flex items-center justify-center text-[#1e1b19] shadow-xs">
                    <span className="material-symbols-outlined text-[18px]">
                      webhook
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-[#1e1b19] truncate">
                      S2S Webhooks
                    </span>
                    <span className="text-[11px] text-[#7f7570]">
                      Real-time callbacks
                    </span>
                  </div>
                </div>
              </div>
            </div>



            {/* Legal & Security Assurance Note */}
            <div className="flex items-start gap-2 text-[#7f7570] text-xs pt-1">
              <span className="material-symbols-outlined text-[16px] text-[#7f7570] shrink-0 mt-0.5">
                info
              </span>
              <p className="leading-relaxed">
                <span className="font-medium text-[#1e1b19]">Note:</span> Marketplace connects directly to your PhonePe merchant account via standard credentials. No wallet or payout custody held by Marketplace.
              </p>
            </div>
          </div>
        </div>

        {/* Secondary Information Bento Section: Telemetry & Gateway Guidelines */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-[#e0d8d5] rounded-xl p-6 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#1e1b19]">
                  verified_user
                </span>
                <h3 className="font-serif-editorial text-[19px] text-[#1e1b19]">
                  Direct Settlement
                </h3>
              </div>
              <p className="text-xs text-[#645d58] leading-relaxed">
                Funds settle straight into your registered nodal business bank account per standard T+1 batch schedules governed by NPCI and PhonePe rules.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#47464a] pt-2 border-t border-[#e0d8d5]/60">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1e1b19]" />
              Zero intermediary escrow
            </div>
          </div>

          <div className="bg-white border border-[#e0d8d5] rounded-xl p-6 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#1e1b19]">
                  currency_exchange
                </span>
                <h3 className="font-serif-editorial text-[19px] text-[#1e1b19]">
                  Refund Pipeline
                </h3>
              </div>
              <p className="text-xs text-[#645d58] leading-relaxed">
                Trigger full or partial refunds directly from the SBS Commerce Orders module without needing to access the PhonePe merchant portal manually.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#7f7570] pt-2 border-t border-[#e0d8d5]/60">
              <span className="material-symbols-outlined text-[14px]">sync</span>
              Real-time S2S reversal support
            </div>
          </div>

          <div className="bg-white border border-[#e0d8d5] rounded-xl p-6 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#1e1b19]">
                  security
                </span>
                <h3 className="font-serif-editorial text-[19px] text-[#1e1b19]">
                  Payment Security
                </h3>
              </div>
              <p className="text-xs text-[#645d58] leading-relaxed">
                SHA256 signature verification enabled on all webhook payloads to safeguard against tampering and duplicate order confirmations.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#7f7570] pt-2 border-t border-[#e0d8d5]/60">
              <span className="material-symbols-outlined text-[14px]">lock</span>
              HMAC-SHA256 checksums
            </div>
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
    <PosShell title="Payment Integrations" subtitle="PhonePe PG">
      {content}
    </PosShell>
  );
}

