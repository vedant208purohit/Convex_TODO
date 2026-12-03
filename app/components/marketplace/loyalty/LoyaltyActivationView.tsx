"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveOrganizationCurrency } from "@/lib/constants/countries";

export function LoyaltyActivationView() {
  const router = useRouter();
  const [isActivatingLater, setIsActivatingLater] = useState(false);
  const [isStartingSetup, setIsStartingSetup] = useState(false);

  const organizations = useQuery(api.organizations.list);
  const installations = useQuery(api.marketplace.listInstallations, {});
  const updateInstallationConfigMutation = useMutation(
    api.marketplace.updateInstallationConfig
  );

  const activeOrg = organizations?.[0];
  const orgName = activeOrg?.name || "Spice Garden";

  // Dynamic currency from countries.ts
  const currencyInfo = useMemo(
    () => resolveOrganizationCurrency(activeOrg),
    [activeOrg],
  );
  const currencySymbol = currencyInfo.symbol || "₹";

  // Check if installation is already live
  const loyaltyInstallation = installations?.find(
    (inst) => inst.appSlug === "prest-loyalty-rewards" || (inst as any).appIdOrSlug === "prest-loyalty-rewards"
  );
  const isAlreadyLive = loyaltyInstallation?.status === "live" || loyaltyInstallation?.status === "active";

  // If already live and completed setup, redirect seamlessly to the Loyalty Dashboard
  React.useEffect(() => {
    if (isAlreadyLive) {
      router.replace("/marketplace/loyalty");
    }
  }, [isAlreadyLive, router]);

  // Action 1: Start Program Setup (Routes to Global Settings Foundation first)
  const handleStartSetup = async () => {
    try {
      setIsStartingSetup(true);
      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        status: "installed",
        statusText: "Installed — Setup in Progress",
        configuration: { setupMode: "pending_setup" },
      });
      router.push("/marketplace/loyalty/settings");
    } catch (err) {
      console.warn("Setup update notice:", err);
      router.push("/marketplace/loyalty/settings");
    } finally {
      setIsStartingSetup(false);
    }
  };

  // Action 2: Activate & Set Up Later (Deferred flow)
  const handleActivateLater = async () => {
    try {
      setIsActivatingLater(true);
      await updateInstallationConfigMutation({
        appIdOrSlug: "prest-loyalty-rewards",
        status: "live",
        statusText: "Active — Setup Deferred",
        configuration: { setupMode: "deferred" },
      });
      router.push("/marketplace");
    } catch (err) {
      console.warn("Deferred activation notice:", err);
      router.push("/marketplace");
    } finally {
      setIsActivatingLater(false);
    }
  };

  return (
    <div className="flex flex-col w-full pb-16 font-sans px-6 lg:px-8">
      {/* Top Auxiliary Sub-Nav / Status Strip */}
      <div className="flex items-center justify-between py-3 mb-6 border-b border-stone-200/80">
        <div className="flex items-center gap-1.5 text-[#7a716b] text-[11px] font-semibold tracking-wide font-sans">
          <Link
            href="/marketplace"
            className="hover:text-[#0c0a09] transition-colors"
          >
            Marketplace
          </Link>
          <span className="material-symbols-outlined text-[13px] text-[#7a716b]/60">chevron_right</span>
          <Link
            href="/marketplace/loyalty"
            className="hover:text-[#0c0a09] transition-colors"
          >
            Loyalty &amp; Rewards
          </Link>
          <span className="material-symbols-outlined text-[13px] text-[#7a716b]/60">chevron_right</span>
          <span className="text-[#0c0a09] font-bold">Program Activation</span>
          <span className="ml-1 px-2 py-0.5 rounded-full bg-[#faf2ee] text-[#0c0a09] border border-[#e7e5e4] text-[10px] font-semibold">
            Step 1 of 2
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200/80 shadow-xs text-[10px] font-bold uppercase tracking-wider text-stone-600">
            <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
            Setup in Progress
          </span>
          <Link
            href="/support"
            className="text-stone-400 hover:text-stone-800 transition-colors p-1 rounded-lg"
          >
            <span className="material-symbols-outlined text-[20px]">help_outline</span>
          </Link>
        </div>
      </div>

      {/* Centered Editorial Stage Header */}
      <div className="max-w-3xl mx-auto w-full text-center mb-10 flex flex-col items-center">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200/80 shadow-xs text-stone-800 text-[10px] font-bold uppercase tracking-wider mb-3">
          <span className="material-symbols-outlined text-[15px] text-[#0c0a09]">stars</span>
          <span>MARKETPLACE ADD-ON ACTIVATION</span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl text-stone-900 font-semibold tracking-tight mb-2">
          Activate Loyalty &amp; Rewards
        </h1>
        <p className="text-xs sm:text-sm text-stone-600 max-w-xl leading-relaxed">
          Your restaurant is ready to start rewarding guests. Choose how you want to begin setting
          up your tier structure and guest recognition engines.
        </p>

        {/* Quick Micro Stats Badge Row */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#eff4ff]/80 text-stone-800 text-xs font-medium border border-blue-100 shadow-xs">
            <span className="material-symbols-outlined text-[16px] text-emerald-600">
              verified
            </span>
            <span>Tier 1 Ledger Sync</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#eff4ff]/80 text-stone-800 text-xs font-medium border border-blue-100 shadow-xs">
            <span className="material-symbols-outlined text-[16px] text-blue-600">flash_on</span>
            <span>Real-time POS Integration</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#eff4ff]/80 text-stone-800 text-xs font-medium border border-blue-100 shadow-xs">
            <span className="material-symbols-outlined text-[16px] text-stone-500">timer</span>
            <span>Average Setup: 2 Mins</span>
          </div>
        </div>
      </div>

      {/* Dual Pathway Cards Grid */}
      <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 items-stretch">
        {/* CARD 1 (RECOMMENDED / IMMEDIATE SETUP) */}
        <div className="group relative flex flex-col justify-between rounded-2xl bg-white border border-stone-200/90 p-7 sm:p-8 shadow-sm transition-all duration-200 hover:shadow-lg">
          {/* Top Recommended Accent Tag */}
          <div className="absolute -top-3.5 left-6 sm:left-8">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-black text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
              <span
                className="material-symbols-outlined text-[13px] text-white"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                hotel_class
              </span>
              Recommended for Restaurants
            </span>
          </div>

          <div>
            {/* Icon & Header Group */}
            <div className="flex items-start justify-between mt-1 mb-4">
              <div className="w-12 h-12 rounded-xl bg-black flex items-center justify-center text-white shadow-xs">
                <span className="material-symbols-outlined text-[26px]">workspace_premium</span>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-lg bg-stone-100 text-stone-600">
                Full Guided Flow
              </span>
            </div>

            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 mb-2 group-hover:text-black transition-colors">
              Set Up My Rewards Program
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 mb-5 leading-relaxed">
              Create your restaurant&apos;s bespoke rewards program now and start issuing guest
              points and tiers immediately.
            </p>

            {/* Divider Line */}
            <div className="h-px w-full bg-stone-100 mb-5" />

            {/* Structured Checklist Section */}
            <div className="mb-6">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-3">
                WHAT HAPPENS NEXT:
              </span>
              <ul className="flex flex-col gap-2.5 text-xs text-stone-800">
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[18px] text-emerald-600 flex-shrink-0 mt-0.5">
                    check_circle
                  </span>
                  <span>
                    Name your currency &amp; program{" "}
                    <span className="text-stone-500">
                      (e.g., {orgName} Reserve Club)
                    </span>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[18px] text-emerald-600 flex-shrink-0 mt-0.5">
                    check_circle
                  </span>
                  <span>
                    Define point earning rule{" "}
                    <span className="text-stone-500">(e.g., {currencySymbol}100 spent = 10 pts)</span>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[18px] text-emerald-600 flex-shrink-0 mt-0.5">
                    check_circle
                  </span>
                  <span>Configure automated guest birthday &amp; milestone treats</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[18px] text-emerald-600 flex-shrink-0 mt-0.5">
                    check_circle
                  </span>
                  <span>Set expiration safeguards and VIP tier thresholds</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[18px] text-emerald-600 flex-shrink-0 mt-0.5">
                    check_circle
                  </span>
                  <span>
                    Establish redemption limits{" "}
                    <span className="text-stone-500">(e.g., max 20% invoice cap)</span>
                  </span>
                </li>
              </ul>
            </div>
          </div>

          {/* Action Footer Block */}
          <div className="pt-4 border-t border-stone-100 bg-white">
            <div className="p-3 rounded-xl bg-[#eff4ff]/60 border border-blue-50 mb-4 flex items-center gap-2 text-stone-600 text-xs">
              <span className="material-symbols-outlined text-[18px] text-stone-800">info</span>
              <span>Takes ~2 minutes. Live receipt previews included prior to final launch.</span>
            </div>
            <button
              type="button"
              disabled={isStartingSetup}
              onClick={handleStartSetup}
              className="w-full h-11 px-5 rounded-xl bg-black hover:bg-stone-800 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm hover:shadow-md transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50"
            >
              {isStartingSetup ? (
                <>
                  <span className="material-symbols-outlined text-[18px] animate-spin">
                    progress_activity
                  </span>
                  <span>Launching Setup...</span>
                </>
              ) : (
                <>
                  <span>Start Program Setup</span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* CARD 2 (LATER OPTION / DEFERRED SETUP) */}
        <div className="group relative flex flex-col justify-between rounded-2xl bg-white border border-stone-200/90 p-7 sm:p-8 shadow-sm transition-all duration-200 hover:shadow-lg">
          {/* Top Secondary Pill Tag */}
          <div className="absolute -top-3.5 left-6 sm:left-8">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-stone-100 text-stone-800 text-[10px] font-bold uppercase tracking-wider shadow-xs border border-stone-200">
              <span className="material-symbols-outlined text-[13px] text-stone-500">
                schedule
              </span>
              Configure at Your Own Pace
            </span>
          </div>

          <div>
            {/* Icon & Header Group */}
            <div className="flex items-start justify-between mt-1 mb-4">
              <div className="w-12 h-12 rounded-xl bg-stone-100 flex items-center justify-center text-stone-800 shadow-xs">
                <span className="material-symbols-outlined text-[26px]">tune</span>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-lg bg-stone-100 text-stone-600">
                Modular Onboarding
              </span>
            </div>

            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 mb-2 group-hover:text-black transition-colors">
              Activate &amp; Set Up Later
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 mb-5 leading-relaxed">
              Enable the Loyalty &amp; Rewards infrastructure now, allowing your culinary &amp;
              marketing team to draft policies before rollout.
            </p>

            {/* Divider Line */}
            <div className="h-px w-full bg-stone-100 mb-5" />

            {/* Structured Checklist Section */}
            <div className="mb-6">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-3">
                INCLUDED WITH THIS OPTION:
              </span>
              <ul className="flex flex-col gap-2.5 text-xs text-stone-700">
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[18px] text-stone-400 flex-shrink-0 mt-0.5">
                    check
                  </span>
                  <span>Add-on will immediately activate in your {orgName} store licensing</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[18px] text-stone-400 flex-shrink-0 mt-0.5">
                    check
                  </span>
                  <span>Access loyalty simulation tools &amp; guest directory anytime</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[18px] text-stone-400 flex-shrink-0 mt-0.5">
                    check
                  </span>
                  <span>No points will be calculated or printed until rules are published</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[18px] text-stone-400 flex-shrink-0 mt-0.5">
                    check
                  </span>
                  <span>
                    Zero downtime or disruption to current table captains and checkout POS
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[18px] text-stone-400 flex-shrink-0 mt-0.5">
                    check
                  </span>
                  <span>Access comprehensive guest audit logs right from the sidebar</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Action Footer Block */}
          <div className="pt-4 border-t border-stone-100 bg-white">
            <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/60 mb-4 flex items-center gap-2 text-stone-600 text-xs">
              <span className="material-symbols-outlined text-[18px] text-stone-800">
                bookmark_manager
              </span>
              <span>Subscription stays active. Resume configuration from sidebar anytime.</span>
            </div>
            <button
              type="button"
              disabled={isActivatingLater}
              onClick={handleActivateLater}
              className="w-full h-11 px-5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50"
            >
              {isActivatingLater ? (
                <>
                  <span className="material-symbols-outlined text-[18px] animate-spin">
                    progress_activity
                  </span>
                  <span>Activating...</span>
                </>
              ) : (
                <span>Activate &amp; Set Up Later</span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Visual Feature Preview Callout (Editorial Enhancement) */}
      <div className="w-full mb-8 p-6 rounded-2xl bg-[#eff4ff]/60 border border-blue-100 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-white border border-stone-200/60 flex items-center justify-center shadow-xs flex-shrink-0">
            <span className="material-symbols-outlined text-[24px] text-[#0c0a09]">
              card_membership
            </span>
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Digital Guest Wallet &amp; Physical QR Passes
            </h3>
            <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
              Both options automatically prepare your POS terminals to scan Apple Wallet &amp;
              Google Pay loyalty cards.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-[10px] font-bold text-stone-600 uppercase tracking-wider bg-white border border-stone-200/80 px-3 py-1.5 rounded-lg shadow-xs">
            Instant Apple Wallet Pass
          </span>
          <span className="text-[10px] font-bold text-stone-600 uppercase tracking-wider bg-white border border-stone-200/80 px-3 py-1.5 rounded-lg shadow-xs">
            Bill Stamping Ready
          </span>
        </div>
      </div>

      {/* Navigation Return Anchor */}
      <div className="w-full text-center mb-6">
        <Link
          href="/marketplace"
          className="inline-flex items-center gap-1.5 text-stone-600 hover:text-stone-900 text-xs font-semibold transition-colors group"
        >
          <span className="material-symbols-outlined text-[18px] group-hover:-translate-x-1 transition-transform">
            arrow_back
          </span>
          <span>Back to Marketplace Applications</span>
        </Link>
      </div>

      {/* Bottom Trust & Compliance Footer Bar */}
      <div className="w-full pt-4 border-t border-stone-200/60 flex flex-wrap items-center justify-center gap-4 text-stone-500 text-[10px] font-bold uppercase tracking-wider">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px] text-emerald-600">
            verified_user
          </span>
          <span>OFFICIAL PREST ADD-ON</span>
        </div>
        <span className="text-stone-300">•</span>
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px] text-stone-700">lock</span>
          <span>SECURE CUSTOMER POINTS LEDGER</span>
        </div>
        <span className="text-stone-300">•</span>
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px] text-stone-700">
            point_of_sale
          </span>
          <span>WORKS WITH PREST POS</span>
        </div>
        <span className="text-stone-300">•</span>
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px] text-stone-700">qr_code</span>
          <span>WORKS WITH QR ORDERING</span>
        </div>
      </div>
    </div>
  );
}

