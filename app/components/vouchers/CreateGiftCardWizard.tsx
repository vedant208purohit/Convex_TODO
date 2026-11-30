"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PosShell } from "../PosShell";
import { Toast, type ToastMessage } from "../Toast";

type VisualTheme = "classic" | "premium" | "celebration";
type PurchaserEligibility = "everyone" | "selected";
type GiftingMode = "myself" | "someone" | "both";

export function CreateGiftCardWizard({
  initialStep = 1,
}: {
  initialStep?: 1 | 2 | 3 | 4;
} = {}) {
  const router = useRouter();

  // Wizard Step State (1 to 4)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(initialStep);

  // Section 01 Form State
  const [giftCardName, setGiftCardName] = useState("Royal Dining Gift Card");
  const [description, setDescription] = useState(
    "Give your loved ones a special dining experience at our restaurant."
  );
  const [theme, setTheme] = useState<VisualTheme>("classic");

  // Section 02 Form State
  const [purchaserEligibility, setPurchaserEligibility] =
    useState<PurchaserEligibility>("everyone");

  // Section 03 Form State
  const [giftingMode, setGiftingMode] = useState<GiftingMode>("both");

  // Step 2: Value & Pricing Engine State
  const [customerPays, setCustomerPays] = useState<number>(4500);
  const [denomination, setDenomination] = useState<number>(5000);

  // Step 3: Dates & Limits State
  const [scheduleType, setScheduleType] = useState<"immediate" | "later">("later");
  const [startDate, setStartDate] = useState("1 December 2026");
  const [startTime, setStartTime] = useState("10:00 AM");
  const [endDate, setEndDate] = useState("31 December 2026");
  const [endTime, setEndTime] = useState("11:59 PM");

  const [validityOption, setValidityOption] = useState<"default" | "never" | "12" | "24" | "custom">("12");
  const [customValidityDays, setCustomValidityDays] = useState<number>(180);

  const [quantityType, setQuantityType] = useState<"unlimited" | "limited">("limited");
  const [totalQuantity, setTotalQuantity] = useState<number>(500);

  const [purchaseCapType, setPurchaseCapType] = useState<"unlimited" | "one" | "max">("max");
  const [maxPerCustomer, setMaxPerCustomer] = useState<number>(5);

  // Step 3: Guest Messaging Notifications State
  const [notifyPurchase, setNotifyPurchase] = useState(true);
  const [notifyRecipient, setNotifyRecipient] = useState(true);
  const [notifyRedemption, setNotifyRedemption] = useState(true);
  const [notifyBalance, setNotifyBalance] = useState(true);
  const [notifyExpiry, setNotifyExpiry] = useState(true);

  // UI Toast & Submission State
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);

  // Dynamic Calculations for Step 2
  const extraValue = Math.max(0, denomination - customerPays);
  const bonusPercent =
    customerPays > 0 && extraValue > 0
      ? ((extraValue / customerPays) * 100).toFixed(1)
      : "0";
  const customerPercent =
    denomination > 0
      ? Math.min(100, Math.round((customerPays / denomination) * 100))
      : 100;
  const restaurantPercent = Math.max(0, 100 - customerPercent);

  const formatINR = (val: number) => "₹" + Number(val || 0).toLocaleString("en-IN");

  const getValidityDisplay = () => {
    switch (validityOption) {
      case "default":
        return "Default Org Policy (Never Expires)";
      case "never":
        return "Never Expires";
      case "12":
        return "12 Months from purchase date";
      case "24":
        return "24 Months from purchase date";
      case "custom":
        return `${customValidityDays} Days from purchase date`;
    }
  };

  const showToast = (
    msg: string,
    type: "success" | "error" | "info" | "warning" = "success",
    subtext?: string
  ) => {
    setToast({ type, message: msg, subtext });
  };

  const handleNextStep = () => {
    if (currentStep < 4) {
      setCurrentStep((prev) => (prev + 1) as 1 | 2 | 3 | 4);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      handlePublish();
    }
  };

  const handlePrevStep = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => (prev - 1) as 1 | 2 | 3 | 4);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePublish = () => {
    setIsPublishModalOpen(true);
  };

  const handleConfirmPublish = () => {
    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setIsPublishModalOpen(false);
      showToast("Gift card offer published successfully! Redirecting to Gift Card Management Dashboard...");
      setTimeout(() => {
        router.push("/vouchers-gift-cards");
      }, 800);
    }, 1000);
  };

  const handleScheduleOffer = () => {
    showToast("Gift card offer scheduled successfully!");
    setTimeout(() => {
      router.push("/vouchers-gift-cards");
    }, 800);
  };

  const handleSaveDraft = () => {
    showToast("Draft saved successfully!");
  };

  // Dynamic Theme Data for Step 1 Live Preview
  const getThemeCanvasStyles = () => {
    switch (theme) {
      case "classic":
        return {
          container:
            "bg-gradient-to-br from-[#FAF8F5] via-[#F5F2EC] to-[#ECE7DD] text-[#0c0a09] border border-[#e7e5e4] shadow-md",
          title: "text-[#0c0a09]",
          subtitle: "text-[#5e5e5e]",
          badge: "bg-[#0c0a09]/10 text-[#0c0a09]",
          tag: "Classic Heritage",
          qrBg: "bg-[#0c0a09]/10 text-[#0c0a09]",
        };
      case "premium":
        return {
          container:
            "bg-gradient-to-br from-[#24211E] via-[#1E1B19] to-[#12100E] text-[#F5E5C9] border border-amber-900/30 shadow-xl",
          title: "text-[#F5E5C9]",
          subtitle: "text-[#C5B59E]",
          badge: "bg-[#F5E5C9]/15 text-[#F5E5C9] border border-[#F5E5C9]/30",
          tag: "Sommelier Cellar",
          qrBg: "bg-[#F5E5C9]/15 text-[#F5E5C9]",
        };
      case "celebration":
        return {
          container:
            "bg-gradient-to-br from-[#4A201A] via-[#381612] to-[#250C09] text-[#FFECE8] border border-red-900/30 shadow-lg",
          title: "text-[#FFDAD6]",
          subtitle: "text-[#D5B0AB]",
          badge: "bg-[#FFDAD6]/15 text-[#FFDAD6] border border-[#FFDAD6]/30",
          tag: "Gourmet Feast",
          qrBg: "bg-[#FFDAD6]/15 text-[#FFDAD6]",
        };
    }
  };

  const themeStyle = getThemeCanvasStyles();

  return (
    <PosShell title="Vouchers & Gift Cards" subtitle="Create Gift Card Stored-Value Pass">
      <div className="flex flex-col w-full px-4 sm:px-6 md:px-8 py-5 sm:py-6 space-y-6 sm:space-y-8 pb-32 font-sans max-w-[1920px] mx-auto min-h-full">
        {/* Project Standard Toast Notification */}
        <Toast toast={toast} onClose={() => setToast(null)} />

        {/* Ambient Top Gradient Bar */}
        <div className="h-1 w-full bg-gradient-to-r from-[#FAF8F5] via-[#0c0a09]/20 to-[#FAF8F5] rounded-full"></div>

        {/* Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs text-[#5e5e5e] font-sans font-medium flex-wrap"
        >
          <Link href="/marketplace" className="hover:text-[#0c0a09] transition-colors hidden sm:inline">
            Marketplace
          </Link>
          <span className="material-symbols-outlined text-[14px] text-[#928c8a] hidden sm:inline">chevron_right</span>
          <Link href="/vouchers-gift-cards" className="hover:text-[#0c0a09] transition-colors">
            Vouchers &amp; Gift Cards
          </Link>
          <span className="material-symbols-outlined text-[14px] text-[#928c8a]">chevron_right</span>
          <span className="text-[#5e5e5e]">Gift Cards</span>
          <span className="material-symbols-outlined text-[14px] text-[#928c8a]">chevron_right</span>
          <span className="text-[#0c0a09] font-semibold">
            {currentStep === 1
              ? "Creation Wizard"
              : currentStep === 2
              ? "Card Value Engine"
              : currentStep === 3
              ? "Dates & Limits"
              : "Review & Publish"}
          </span>
        </nav>

        {/* Wizard Hero Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#e7e5e4]">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#eae1da] text-[#1f1b17] font-semibold text-[10px] tracking-widest uppercase">
                <span className="w-1.5 h-1.5 rounded-full bg-[#0c0a09]"></span>
                PREPAID STORED-VALUE INSTRUMENT
              </span>
              {currentStep === 4 ? (
                <span className="text-[#5e5e5e] text-[11px] font-mono flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px] text-emerald-600">verified</span>
                  Draft ID: GC-88219-V5
                </span>
              ) : currentStep === 1 ? (
                <span className="text-[#5e5e5e] text-[11px] font-mono">SYS-VER 4.8.2</span>
              ) : null}
            </div>
            <h1 className="font-garamond text-3xl sm:text-4xl font-bold text-[#0c0a09] tracking-tight">
              {currentStep === 1
                ? "Create Gift Card"
                : currentStep === 2
                ? "Set Gift Card Amount"
                : currentStep === 3
                ? "Dates & Gift Card Limits"
                : "Review & Publish Gift Card"}
            </h1>
            <p className="text-xs sm:text-sm text-[#5e5e5e] mt-1 max-w-2xl leading-relaxed">
              {currentStep === 1
                ? "Give your customers a gift they can share with friends and family. Designed for bespoke gastronomic gifting and advance restaurant revenue."
                : currentStep === 2
                ? "Choose how much customers pay and how much stored money they receive on their dining pass."
                : currentStep === 3
                ? "Decide when customers can purchase this gift card and how many can be issued."
                : "Check all your gift card details before making it available to customers. Ensure stored-value bonuses and outlet eligibility comply with POS ledger balance policies."}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentStep === 4 ? (
              <span className="px-3.5 py-1.5 rounded-full bg-[#f5f3ef] border border-[#e7e5e4] text-[#0c0a09] text-xs font-semibold flex items-center gap-2 shadow-xs">
                <span className="inline-block w-2 h-2 rounded-full bg-[#0c0a09] animate-pulse"></span>
                Step 4 of 4 • Final Review
              </span>
            ) : (
              <div className="px-3.5 py-2 rounded-xl bg-[#f5f3ef] flex items-center gap-3 border border-[#e7e5e4]">
                <div className="w-8 h-8 rounded-full bg-[#f5f3ef] flex items-center justify-center text-[#0c0a09]">
                  <span className="material-symbols-outlined text-[18px]">verified_user</span>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#0c0a09]">
                    {currentStep === 3
                      ? "Legal Tender Emulation Mode"
                      : currentStep === 2
                      ? "Legal Tender Emulation Mode"
                      : "GTS Alma Vault"}
                  </p>
                  <p className="text-[11px] text-[#5e5e5e]">
                    {currentStep === 3
                      ? "Closed-Loop Restaurant Pass"
                      : currentStep === 2
                      ? "Instant Stored Value Pass"
                      : "Instant Pass Settlement"}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Stepper Bar (Horizontal 4 Steps) */}
        <div className="bg-white rounded-2xl p-3 sm:p-4 border border-[#e7e5e4] shadow-xs">
          <ol className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            {/* Step 1 */}
            <li
              onClick={() => setCurrentStep(1)}
              className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-all ${
                currentStep === 1
                  ? "bg-[#f5f3ef] border border-[#e7e5e4] shadow-xs"
                  : "bg-white hover:bg-[#faf8f5]"
              }`}
            >
              <div
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-xs ${
                  currentStep > 1
                    ? "bg-[#0c0a09] text-white"
                    : currentStep === 1
                    ? "bg-[#0c0a09] text-white"
                    : "bg-[#f5f3ef] text-[#5e5e5e] border border-[#e7e5e4]"
                }`}
              >
                {currentStep > 1 ? (
                  <span className="material-symbols-outlined text-[16px]">check</span>
                ) : (
                  "1"
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] text-[#5e5e5e] uppercase tracking-wider font-semibold">
                  Step 01
                </span>
                <span className="block text-xs font-bold text-[#0c0a09] truncate">
                  Card Details
                </span>
              </div>
              <span className="hidden md:block ml-auto text-stone-300 font-mono">/</span>
            </li>

            {/* Step 2 */}
            <li
              onClick={() => setCurrentStep(2)}
              className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-all ${
                currentStep === 2
                  ? "bg-[#f5f3ef] border border-[#e7e5e4] shadow-xs"
                  : "bg-white hover:bg-[#faf8f5]"
              }`}
            >
              <div
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-xs ${
                  currentStep > 2
                    ? "bg-[#0c0a09] text-white"
                    : currentStep === 2
                    ? "bg-[#0c0a09] text-white"
                    : "bg-[#f5f3ef] text-[#5e5e5e] border border-[#e7e5e4]"
                }`}
              >
                {currentStep > 2 ? (
                  <span className="material-symbols-outlined text-[16px]">check</span>
                ) : (
                  "2"
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] text-[#5e5e5e] uppercase tracking-wider font-semibold">
                  {currentStep === 2 ? "Active Step" : "Step 02"}
                </span>
                <span className="block text-xs font-bold text-[#0c0a09] truncate">
                  Card Value
                </span>
              </div>
              <span className="hidden md:block ml-auto text-stone-300 font-mono">/</span>
            </li>

            {/* Step 3 */}
            <li
              onClick={() => setCurrentStep(3)}
              className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-all ${
                currentStep === 3
                  ? "bg-[#f5f3ef] border border-[#e7e5e4] shadow-xs"
                  : "bg-white hover:bg-[#faf8f5]"
              }`}
            >
              <div
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-xs ${
                  currentStep > 3
                    ? "bg-[#0c0a09] text-white"
                    : currentStep === 3
                    ? "bg-[#0c0a09] text-white"
                    : "bg-[#f5f3ef] text-[#5e5e5e] border border-[#e7e5e4]"
                }`}
              >
                {currentStep > 3 ? (
                  <span className="material-symbols-outlined text-[16px]">check</span>
                ) : (
                  "3"
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] text-[#5e5e5e] uppercase tracking-wider font-semibold">
                  {currentStep === 3 ? "Active Step" : "Step 03"}
                </span>
                <span className="block text-xs font-bold text-[#0c0a09] truncate">
                  Dates &amp; Limits
                </span>
              </div>
              <span className="hidden md:block ml-auto text-stone-300 font-mono">/</span>
            </li>

            {/* Step 4 */}
            <li
              onClick={() => setCurrentStep(4)}
              className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-all ${
                currentStep === 4
                  ? "bg-[#f5f3ef] border border-[#e7e5e4] shadow-xs"
                  : "bg-white hover:bg-[#faf8f5]"
              }`}
            >
              <div
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-xs ${
                  currentStep === 4
                    ? "bg-[#0c0a09] text-white"
                    : "bg-[#f5f3ef] text-[#5e5e5e] border border-[#e7e5e4]"
                }`}
              >
                4
              </div>
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] text-[#5e5e5e] uppercase tracking-wider font-semibold">
                  {currentStep === 4 ? "Final Step" : "Step 04"}
                </span>
                <span className="block text-xs font-bold text-[#0c0a09] truncate">
                  Review &amp; Publish
                </span>
              </div>
            </li>
          </ol>

          {/* Step 4 Validation Banner */}
          {currentStep === 4 && (
            <div className="mt-3 flex items-center justify-between flex-wrap gap-2 px-4 py-2.5 rounded-xl bg-[#f5f3ef] border border-[#e7e5e4] text-[#0c0a09]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">check_circle</span>
                <span className="text-xs font-semibold">All 8 validation checks passed</span>
                <span className="text-[#5e5e5e] text-xs hidden sm:inline">• Ready for immediate or scheduled issuance</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#5e5e5e] font-mono">
                <span className="material-symbols-outlined text-[14px]">lock</span>
                Encrypted Ledger Protocol
              </div>
            </div>
          )}
        </div>

        {/* Wizard Workspace: Dual-Column Bento Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* Left Column: Form Configuration Canvas (7.5 cols on desktop) */}
          <div className="lg:col-span-8 space-y-6 min-w-0">
            {/* STEP 1 CONTENT: GIFT CARD INFORMATION, WHO CAN PURCHASE, GIFTING OPTIONS */}
            {currentStep === 1 && (
              <>
                {/* SECTION 01: GIFT CARD INFORMATION */}
                <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-5">
                  <div className="flex items-center justify-between pb-3 border-b border-[#f1edec]">
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-0.5 rounded-md bg-[#f1edec] text-[10px] text-[#0c0a09] font-bold tracking-wider">
                        01
                      </span>
                      <div>
                        <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                          Gift Card Information
                        </h2>
                        <p className="text-xs text-[#5e5e5e]">
                          General identity, title, and visual themes for this voucher pass.
                        </p>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[#5e5e5e] text-[20px]">
                      badge
                    </span>
                  </div>

                  {/* Gift Card Name */}
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label htmlFor="gc-name" className="text-xs sm:text-sm text-[#0c0a09] font-semibold">
                        Gift Card Name <span className="text-red-500">*</span>
                      </label>
                      <span className="text-[11px] text-[#5e5e5e]">Max 40 chars</span>
                    </div>
                    <div className="relative">
                      <input
                        id="gc-name"
                        type="text"
                        maxLength={40}
                        value={giftCardName}
                        onChange={(e) => setGiftCardName(e.target.value)}
                        placeholder="e.g. Vintage Tasting Voucher"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf8f5] text-[#0c0a09] text-xs sm:text-sm border border-[#e7e5e4] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#0c0a09] transition-all"
                      />
                      <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-emerald-600 text-[18px]">
                        verified
                      </span>
                    </div>
                  </div>

                  {/* Short Description */}
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label htmlFor="gc-desc" className="text-xs sm:text-sm text-[#0c0a09] font-semibold">
                        Short Description
                      </label>
                      <span className="text-[11px] text-[#5e5e5e]">Displayed on web storefront</span>
                    </div>
                    <textarea
                      id="gc-desc"
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Give your loved ones a special dining experience at our restaurant."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf8f5] text-[#0c0a09] text-xs sm:text-sm border border-[#e7e5e4] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#0c0a09] transition-all resize-none"
                    />
                  </div>

                  {/* Gift Card Artwork */}
                  <div>
                    <label className="block text-xs sm:text-sm text-[#0c0a09] font-semibold mb-2">
                      Gift Card Artwork
                    </label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Dropzone Card */}
                      <div
                        onClick={() => showToast("Image upload dialog opened")}
                        className="p-4 rounded-xl bg-[#faf8f5] border border-dashed border-[#e7e5e4] flex flex-col items-center justify-center text-center group cursor-pointer hover:bg-[#f5f3ef] transition-all"
                      >
                        <div className="w-10 h-10 rounded-full bg-white border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] mb-2 group-hover:scale-105 transition-transform shadow-xs">
                          <span className="material-symbols-outlined text-[20px]">cloud_upload</span>
                        </div>
                        <p className="text-xs font-semibold text-[#0c0a09]">Upload custom image</p>
                        <p className="text-[10px] text-[#5e5e5e] mt-0.5">
                          PNG, JPG or WebP up to 5MB (16:9 ratio)
                        </p>
                      </div>

                      {/* Template Selector Card */}
                      <div className="p-4 rounded-xl bg-[#f5f3ef] border border-[#e7e5e4] flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-amber-600 text-[18px]">
                                auto_awesome
                              </span>
                              <span className="text-xs font-semibold text-[#0c0a09]">
                                Curated PREST Presets
                              </span>
                            </div>
                            <span className="px-2 py-0.5 rounded bg-white text-[10px] text-[#0c0a09] font-bold border border-[#e7e5e4]">
                              12 Assets
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5e5e5e] mt-2 leading-relaxed">
                            Access our house library of Michelin-inspired imagery and culinary engravings.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => showToast("Browsing PREST Preset Library...")}
                          className="mt-3 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-white text-[#0c0a09] text-xs font-medium hover:bg-[#faf8f5] transition-colors shadow-xs border border-[#e7e5e4] cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">photo_library</span>
                          Browse Preset Library
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Gift Card Visual Themes Selection */}
                  <div className="pt-2">
                    <label className="block text-xs sm:text-sm text-[#0c0a09] font-semibold mb-2">
                      Visual Theme &amp; Typography
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Theme 1: Classic */}
                      <div
                        onClick={() => setTheme("classic")}
                        className={`relative rounded-xl p-3 cursor-pointer transition-all border ${
                          theme === "classic"
                            ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                            : "bg-[#f5f3ef] border-[#e7e5e4] hover:bg-[#faf8f5]"
                        }`}
                      >
                        <div className="aspect-[16/10] rounded-lg overflow-hidden relative mb-2.5 bg-gradient-to-br from-[#FAF8F5] via-[#F5F2EC] to-[#ECE7DD] p-2 flex flex-col justify-between border border-[#e7e5e4]">
                          <div className="flex justify-between items-start">
                            <span className="text-[8px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                              PREST CLASSIC
                            </span>
                            <span className="material-symbols-outlined text-[#0c0a09] text-[13px]">
                              restaurant
                            </span>
                          </div>
                          <div>
                            <p className="font-garamond text-[11px] leading-tight text-[#0c0a09] font-bold">
                              Alma Reserve
                            </p>
                            <p className="text-[8px] text-[#5e5e5e] font-mono">CODE: PR-9024</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs font-bold text-[#0c0a09]">Classic</p>
                            <p className="text-[10px] text-[#5e5e5e]">Crisp cream linen</p>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center ${
                              theme === "classic"
                                ? "bg-[#0c0a09] text-white"
                                : "bg-[#e4e2de]"
                            }`}
                          >
                            {theme === "classic" && (
                              <span className="material-symbols-outlined text-[13px]">check</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Theme 2: Premium Noir */}
                      <div
                        onClick={() => setTheme("premium")}
                        className={`relative rounded-xl p-3 cursor-pointer transition-all border ${
                          theme === "premium"
                            ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                            : "bg-[#f5f3ef] border-[#e7e5e4] hover:bg-[#faf8f5]"
                        }`}
                      >
                        <div className="aspect-[16/10] rounded-lg overflow-hidden relative mb-2.5 bg-gradient-to-br from-[#24211E] via-[#1E1B19] to-[#12100E] p-2 flex flex-col justify-between text-[#F5E5C9]">
                          <div className="flex justify-between items-start">
                            <span className="text-[8px] uppercase tracking-wider text-[#C5B59E] font-semibold">
                              NOIR EDITORIAL
                            </span>
                            <span className="material-symbols-outlined text-[13px] text-amber-300">
                              workspace_premium
                            </span>
                          </div>
                          <div>
                            <p className="font-garamond text-[11px] leading-tight text-[#F5E5C9] font-bold">
                              Sommelier Cellar
                            </p>
                            <p className="text-[8px] text-[#C5B59E] font-mono">GOLD FOIL FINISH</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs font-bold text-[#0c0a09]">Premium</p>
                            <p className="text-[10px] text-[#5e5e5e]">Charcoal gold trim</p>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center ${
                              theme === "premium"
                                ? "bg-[#0c0a09] text-white"
                                : "bg-[#e4e2de]"
                            }`}
                          >
                            {theme === "premium" && (
                              <span className="material-symbols-outlined text-[13px]">check</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Theme 3: Celebration */}
                      <div
                        onClick={() => setTheme("celebration")}
                        className={`relative rounded-xl p-3 cursor-pointer transition-all border ${
                          theme === "celebration"
                            ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                            : "bg-[#f5f3ef] border-[#e7e5e4] hover:bg-[#faf8f5]"
                        }`}
                      >
                        <div className="aspect-[16/10] rounded-lg overflow-hidden relative mb-2.5 bg-gradient-to-br from-[#4A201A] via-[#381612] to-[#250C09] p-2 flex flex-col justify-between text-[#FFECE8]">
                          <div className="flex justify-between items-start">
                            <span className="text-[8px] uppercase tracking-wider text-[#D5B0AB] font-semibold">
                              FESTIVE WARMTH
                            </span>
                            <span className="material-symbols-outlined text-[13px] text-[#FFB4AB]">
                              celebration
                            </span>
                          </div>
                          <div>
                            <p className="font-garamond text-[11px] leading-tight text-[#FFECE8] font-bold">
                              Gourmet Feast
                            </p>
                            <p className="text-[8px] text-[#D5B0AB] font-mono">TERRACOTTA &amp; WINE</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs font-bold text-[#0c0a09]">Celebration</p>
                            <p className="text-[10px] text-[#5e5e5e]">Warm wine terracotta</p>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center ${
                              theme === "celebration"
                                ? "bg-[#0c0a09] text-white"
                                : "bg-[#e4e2de]"
                            }`}
                          >
                            {theme === "celebration" && (
                              <span className="material-symbols-outlined text-[13px]">check</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* SECTION 02: WHO CAN PURCHASE? */}
                <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#f1edec]">
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-0.5 rounded-md bg-[#f1edec] text-[10px] text-[#0c0a09] font-bold tracking-wider">
                        02
                      </span>
                      <div>
                        <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                          Who Can Purchase?
                        </h2>
                        <p className="text-xs text-[#5e5e5e]">
                          Define audience eligibility and sale channel visibility.
                        </p>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[#5e5e5e] text-[20px]">
                      groups
                    </span>
                  </div>

                  <div className="space-y-3">
                    {/* Option 1: Everyone */}
                    <label
                      className={`flex items-start gap-3.5 p-3.5 sm:p-4 rounded-xl cursor-pointer transition-all border ${
                        purchaserEligibility === "everyone"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="purchaser-eligibility"
                        value="everyone"
                        checked={purchaserEligibility === "everyone"}
                        onChange={() => setPurchaserEligibility("everyone")}
                        className="mt-1 accent-[#0c0a09] w-4 h-4 cursor-pointer"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <p className="text-xs sm:text-sm font-bold text-[#0c0a09]">
                            Everyone (Publicly Available)
                          </p>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#eae1da] text-[#1f1b17] text-[10px] font-semibold">
                            Recommended
                          </span>
                        </div>
                        <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                          Anyone can purchase this gift card on the customer QR web app, your restaurant website, or over-the-counter POS terminal.
                        </p>
                      </div>
                    </label>

                    {/* Option 2: Selected Customers */}
                    <label
                      className={`flex items-start gap-3.5 p-3.5 sm:p-4 rounded-xl cursor-pointer transition-all border ${
                        purchaserEligibility === "selected"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="purchaser-eligibility"
                        value="selected"
                        checked={purchaserEligibility === "selected"}
                        onChange={() => setPurchaserEligibility("selected")}
                        className="mt-1 accent-[#0c0a09] w-4 h-4 cursor-pointer"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <p className="text-xs sm:text-sm font-semibold text-[#0c0a09]">
                            Selected Customers Only
                          </p>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#f1edec] text-[#5e5e5e] text-[10px] font-medium">
                            Restricted Access
                          </span>
                        </div>
                        <p className="text-xs text-[#5e5e5e] mt-1 leading-relaxed">
                          Only selected VIP, culinary club members, or specific loyalty tier customers can view and purchase this tier.
                        </p>
                      </div>
                    </label>
                  </div>
                </section>

                {/* SECTION 03: GIFTING OPTIONS */}
                <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#f1edec]">
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-0.5 rounded-md bg-[#f1edec] text-[10px] text-[#0c0a09] font-bold tracking-wider">
                        03
                      </span>
                      <div>
                        <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                          Gifting Options &amp; Delivery
                        </h2>
                        <p className="text-xs text-[#5e5e5e]">
                          Control recipient customization and digital delivery pipelines.
                        </p>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[#5e5e5e] text-[20px]">
                      send
                    </span>
                  </div>

                  {/* Gifting Mode Toggle Radios */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
                    <label
                      className={`p-3 rounded-xl cursor-pointer transition-all border flex items-center gap-3 ${
                        giftingMode === "myself"
                          ? "bg-[#faf8f5] border-[#0c0a09]"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="gifting-mode"
                        value="myself"
                        checked={giftingMode === "myself"}
                        onChange={() => setGiftingMode("myself")}
                        className="accent-[#0c0a09]"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#0c0a09]">Buy for Myself</p>
                        <p className="text-[10px] text-[#5e5e5e]">Self-purchase pass</p>
                      </div>
                    </label>

                    <label
                      className={`p-3 rounded-xl cursor-pointer transition-all border flex items-center gap-3 ${
                        giftingMode === "someone"
                          ? "bg-[#faf8f5] border-[#0c0a09]"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="gifting-mode"
                        value="someone"
                        checked={giftingMode === "someone"}
                        onChange={() => setGiftingMode("someone")}
                        className="accent-[#0c0a09]"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#0c0a09]">Gift to Someone Else</p>
                        <p className="text-[10px] text-[#5e5e5e]">Recipient only</p>
                      </div>
                    </label>

                    <label
                      className={`p-3 rounded-xl cursor-pointer transition-all border flex items-center gap-3 ${
                        giftingMode === "both"
                          ? "bg-[#faf8f5] border-[#0c0a09]"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="gifting-mode"
                        value="both"
                        checked={giftingMode === "both"}
                        onChange={() => setGiftingMode("both")}
                        className="accent-[#0c0a09]"
                      />
                      <div>
                        <p className="text-xs font-bold text-[#0c0a09]">Allow Both</p>
                        <p className="text-[10px] text-[#5e5e5e]">Buyer selects at checkout</p>
                      </div>
                    </label>
                  </div>

                  {/* Informational Input Preview Box */}
                  <div className="bg-[#f5f3ef] rounded-xl p-4 sm:p-5 space-y-4 border border-[#e7e5e4]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                          forward_to_inbox
                        </span>
                        <span className="text-xs font-bold text-[#0c0a09]">
                          Checkout Recipient Fields Preview
                        </span>
                      </div>
                      <span className="text-[10px] text-[#5e5e5e] font-medium">
                        Appears in customer checkout flow
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] text-[#5e5e5e] uppercase tracking-wider mb-1 font-semibold">
                          Recipient Name
                        </label>
                        <div className="px-3 py-2 rounded-lg bg-white text-[#5e5e5e] text-xs border border-[#e7e5e4]">
                          e.g. Eleanor Vance
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#5e5e5e] uppercase tracking-wider mb-1 font-semibold">
                          Recipient Mobile Number
                        </label>
                        <div className="px-3 py-2 rounded-lg bg-white text-[#5e5e5e] text-xs border border-[#e7e5e4] flex items-center gap-2">
                          <span className="font-semibold text-[#0c0a09] font-mono">+91</span>
                          <span>98765 43210</span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] text-[#5e5e5e] uppercase tracking-wider mb-1 font-semibold">
                        Optional Personal Message
                      </label>
                      <div className="px-3 py-2.5 rounded-lg bg-white text-[#5e5e5e] text-xs border border-[#e7e5e4] italic">
                        “Wishing you an unforgettable culinary evening at Ristori de l&apos;Alma!”
                      </div>
                    </div>

                    {/* Settlement Note */}
                    <div className="p-3 rounded-lg bg-white border border-[#e7e5e4] flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-[#0c0a09] text-[18px] shrink-0 mt-0.5">
                        mark_chat_read
                      </span>
                      <p className="text-[11px] text-[#5e5e5e] leading-relaxed">
                        <strong className="font-semibold text-[#0c0a09]">
                          Omni-Channel Instant Dispatch:
                        </strong>{" "}
                        Instant digital stored-value passes are automatically dispatched via WhatsApp, encrypted SMS, and branded Apple Wallet/Google Wallet pass links as soon as payment is settled.
                      </p>
                    </div>
                  </div>
                </section>
              </>
            )}

            {/* STEP 2 CONTENT: DEDICATED VALUE ENGINE MATCHING SPEC */}
            {currentStep === 2 && (
              <div className="space-y-6">
                {/* Section 01 & 02: Price Input & Value Engine Container */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-6">
                  {/* SECTION 01 — CUSTOMER PAYMENT */}
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold">
                          Section 01
                        </span>
                        <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09] mt-0.5">
                          How Much Will the Customer Pay?
                        </h2>
                      </div>
                      <span className="text-[10px] text-[#5e5e5e] bg-[#f5f3ef] px-2 py-0.5 rounded font-medium">
                        Upfront Outflow
                      </span>
                    </div>

                    <div className="relative group mt-2">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg sm:text-xl font-bold text-[#0c0a09] pointer-events-none">
                        ₹
                      </span>
                      <input
                        id="input-customer-pay"
                        type="number"
                        step="100"
                        value={customerPays}
                        onChange={(e) => setCustomerPays(Number(e.target.value) || 0)}
                        placeholder="0.00"
                        className="w-full pl-9 pr-16 py-3 bg-[#faf8f5] text-[#0c0a09] text-lg sm:text-xl font-bold rounded-xl border border-[#e7e5e4] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#0c0a09] transition-all"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs uppercase text-[#5e5e5e] font-bold">
                        INR
                      </span>
                    </div>
                    <p className="text-xs text-[#5e5e5e]">
                      The net collected payment at POS checkout or digital gift shop gateway.
                    </p>
                  </div>

                  {/* Inter-field transition marker */}
                  <div className="flex items-center gap-3">
                    <div className="h-[1px] flex-1 bg-[#e7e5e4]"></div>
                    <div className="w-8 h-8 rounded-full bg-[#f5f3ef] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] shadow-2xs shrink-0">
                      <svg
                        className="w-3.5 h-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </div>
                    <div className="h-[1px] flex-1 bg-[#e7e5e4]"></div>
                  </div>

                  {/* SECTION 02 — GIFT CARD VALUE */}
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold">
                          Section 02
                        </span>
                        <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09] mt-0.5">
                          How Much Money Will the Customer Receive?
                        </h2>
                      </div>
                      <span className="text-[10px] text-[#5e5e5e] bg-[#f5f3ef] px-2 py-0.5 rounded font-medium">
                        Stored Principal
                      </span>
                    </div>

                    <div className="relative group mt-2">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg sm:text-xl font-bold text-[#0c0a09] pointer-events-none">
                        ₹
                      </span>
                      <input
                        id="input-card-value"
                        type="number"
                        step="100"
                        value={denomination}
                        onChange={(e) => setDenomination(Number(e.target.value) || 0)}
                        placeholder="0.00"
                        className="w-full pl-9 pr-16 py-3 bg-[#faf8f5] text-[#0c0a09] text-lg sm:text-xl font-bold rounded-xl border border-[#e7e5e4] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#0c0a09] transition-all"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs uppercase text-[#5e5e5e] font-bold">
                        INR
                      </span>
                    </div>
                    <p className="text-xs text-[#5e5e5e]">
                      Full redeemable store credit credited onto the card pass identifier.
                    </p>
                  </div>

                  {/* Dynamic Live Calculation Strip */}
                  <div className="bg-[#f5f3ef] rounded-xl p-4 flex flex-col gap-3 border border-[#e7e5e4]">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#0c0a09]">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#5e5e5e] font-medium">Customer Pays:</span>
                        <span className="font-semibold text-[#0c0a09]">{formatINR(customerPays)}</span>
                      </div>
                      <span className="text-[#e7e5e4]">|</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#5e5e5e] font-medium">Gift Card Value:</span>
                        <span className="font-semibold text-[#0c0a09]">{formatINR(denomination)}</span>
                      </div>
                      <span className="text-[#e7e5e4]">|</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#5e5e5e] font-medium">Extra Value:</span>
                        <span className="font-bold text-emerald-700">
                          {formatINR(extraValue)} (+{bonusPercent}% Bonus)
                        </span>
                      </div>
                    </div>

                    {/* High-Contrast Promotional Highlight Banner */}
                    <div className="w-full bg-[#0c0a09] text-white py-3 px-4 rounded-xl flex items-center justify-between shadow-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="material-symbols-outlined text-[20px] text-amber-300">
                          redeem
                        </span>
                        <span className="text-xs sm:text-sm tracking-wide uppercase font-bold font-mono">
                          PAY {formatINR(customerPays)} → GET {formatINR(denomination)} GIFT CARD
                        </span>
                      </div>
                      <span className="text-[10px] uppercase tracking-widest bg-white/10 px-2 py-0.5 rounded text-white/90">
                        Zero Spoilage
                      </span>
                    </div>
                  </div>
                </div>

                {/* SECTION 03 — HOW GIFT CARD BALANCE WORKS */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs flex flex-col gap-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold">
                      Section 03
                    </span>
                    <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09] mt-0.5">
                      Flexible Gift Card Usage
                    </h2>
                    <p className="text-xs text-[#5e5e5e] mt-1">
                      Gift cards function like liquid cash balances without promotional friction.
                    </p>
                  </div>

                  {/* 3 Feature Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                    <div className="bg-[#faf8f5] p-4 rounded-xl flex flex-col gap-2 border border-[#e7e5e4]">
                      <div className="w-9 h-9 rounded-lg bg-white border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] shadow-2xs">
                        <span className="material-symbols-outlined text-[20px]">schedule</span>
                      </div>
                      <h3 className="text-xs sm:text-sm font-semibold text-[#0c0a09]">1. Use Anytime</h3>
                      <p className="text-xs text-[#5e5e5e] leading-relaxed">
                        Customers can use their gift card whenever they visit your restaurant, subject to its validity.
                      </p>
                    </div>

                    <div className="bg-[#faf8f5] p-4 rounded-xl flex flex-col gap-2 border border-[#e7e5e4]">
                      <div className="w-9 h-9 rounded-lg bg-white border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] shadow-2xs">
                        <span className="material-symbols-outlined text-[20px]">repeat</span>
                      </div>
                      <h3 className="text-xs sm:text-sm font-semibold text-[#0c0a09]">2. Multi-Visit Spend</h3>
                      <p className="text-xs text-[#5e5e5e] leading-relaxed">
                        Customers can use any amount from their available gift card balance across multiple dining occasions.
                      </p>
                    </div>

                    <div className="bg-[#faf8f5] p-4 rounded-xl flex flex-col gap-2 border border-[#e7e5e4]">
                      <div className="w-9 h-9 rounded-lg bg-white border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] shadow-2xs">
                        <span className="material-symbols-outlined text-[20px]">savings</span>
                      </div>
                      <h3 className="text-xs sm:text-sm font-semibold text-[#0c0a09]">3. Balance Preserved</h3>
                      <p className="text-xs text-[#5e5e5e] leading-relaxed">
                        Unused money automatically stays preserved in the gift card pass for the next visit.
                      </p>
                    </div>
                  </div>

                  {/* Clear Example Simulation Box */}
                  <div className="bg-[#f5f3ef] rounded-xl p-4 sm:p-5 flex flex-col gap-3 border border-[#e7e5e4]">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[#0c0a09] text-[18px]">
                        account_balance_wallet
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-[#0c0a09] font-bold">
                        Simulated Dining Drawdown
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 py-1 text-xs">
                      <div className="bg-white p-3 rounded-lg flex flex-col border border-[#e7e5e4]">
                        <span className="text-[#5e5e5e] text-[10px] uppercase font-semibold">Initial Card</span>
                        <span className="font-bold text-[#0c0a09] text-base mt-0.5">
                          {formatINR(denomination)}
                        </span>
                      </div>
                      <div className="bg-white p-3 rounded-lg flex flex-col border border-[#e7e5e4]">
                        <span className="text-[#5e5e5e] text-[10px] uppercase font-semibold">First Visit Dinner</span>
                        <span className="font-semibold text-rose-700 text-base mt-0.5">
                          - ₹2,000 used
                        </span>
                      </div>
                      <div className="bg-white p-3 rounded-lg flex flex-col border border-[#e7e5e4]">
                        <span className="text-[#5e5e5e] text-[10px] uppercase font-semibold">Remaining Balance</span>
                        <span className="font-bold text-emerald-700 text-base mt-0.5">
                          {formatINR(Math.max(0, denomination - 2000))} Available
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[#5e5e5e] pt-1">
                      <span className="material-symbols-outlined text-[16px] text-[#0c0a09]">
                        trending_flat
                      </span>
                      <span>
                        Next Visit: Customer can use the remaining{" "}
                        <strong className="text-[#0c0a09] font-semibold">
                          {formatINR(Math.max(0, denomination - 2000))}
                        </strong>{" "}
                        seamlessly without threshold barriers.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3 CONTENT: DATES & GIFT CARD LIMITS MATCHING SPEC */}
            {currentStep === 3 && (
              <div className="space-y-6">
                {/* SECTION 01: OFFER PERIOD */}
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[#f1edec]">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#5e5e5e] uppercase tracking-widest font-semibold">
                        Section 01
                      </span>
                      <span className="w-1 h-1 rounded-full bg-stone-400"></span>
                      <span className="text-xs text-[#5e5e5e]">Timeline</span>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">
                      date_range
                    </span>
                  </div>

                  <div>
                    <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                      When Can Customers Purchase This Gift Card?
                    </h2>
                    <p className="text-xs text-[#5e5e5e] mt-0.5">
                      Determine the exact sales window availability for this card on digital storefronts.
                    </p>
                  </div>

                  <div className="space-y-3 pt-1">
                    {/* Radio 1: Start Immediately */}
                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-xl transition-all cursor-pointer border ${
                        scheduleType === "immediate"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="offer_schedule"
                        value="immediate"
                        checked={scheduleType === "immediate"}
                        onChange={() => setScheduleType("immediate")}
                        className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                      />
                      <div className="flex-1">
                        <span className="text-xs sm:text-sm text-[#0c0a09] font-semibold block">
                          Start Immediately
                        </span>
                        <span className="text-xs text-[#5e5e5e] block mt-0.5">
                          The gift card offer becomes available as soon as it is published.
                        </span>
                      </div>
                    </label>

                    {/* Radio 2: Schedule for Later */}
                    <div
                      className={`p-4 rounded-xl border transition-all space-y-4 ${
                        scheduleType === "later"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4]"
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="radio"
                          name="offer_schedule"
                          value="later"
                          checked={scheduleType === "later"}
                          onChange={() => setScheduleType("later")}
                          className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                        />
                        <div className="flex-1">
                          <span className="text-xs sm:text-sm text-[#0c0a09] font-semibold block">
                            Schedule for Later
                          </span>
                          <span className="text-xs text-[#5e5e5e] block mt-0.5">
                            Specify a precise calendar date and time window for the issuance campaign.
                          </span>
                        </div>
                      </label>

                      {/* 2x2 Date-Time Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 pl-7">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-[#5e5e5e]">Start Date</label>
                          <div className="relative flex items-center">
                            <span className="material-symbols-outlined absolute left-3 text-[18px] text-[#5e5e5e] pointer-events-none">
                              calendar_today
                            </span>
                            <input
                              type="text"
                              value={startDate}
                              onChange={(e) => setStartDate(e.target.value)}
                              className="w-full pl-9 pr-3 py-2 bg-white text-[#0c0a09] text-xs font-medium rounded-lg border border-[#e7e5e4] focus:outline-none focus:ring-1 focus:ring-[#0c0a09]"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-[#5e5e5e]">Start Time</label>
                          <div className="relative flex items-center">
                            <span className="material-symbols-outlined absolute left-3 text-[18px] text-[#5e5e5e] pointer-events-none">
                              schedule
                            </span>
                            <input
                              type="text"
                              value={startTime}
                              onChange={(e) => setStartTime(e.target.value)}
                              className="w-full pl-9 pr-3 py-2 bg-white text-[#0c0a09] text-xs font-medium rounded-lg border border-[#e7e5e4] focus:outline-none focus:ring-1 focus:ring-[#0c0a09]"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-[#5e5e5e]">End Date</label>
                          <div className="relative flex items-center">
                            <span className="material-symbols-outlined absolute left-3 text-[18px] text-[#5e5e5e] pointer-events-none">
                              event
                            </span>
                            <input
                              type="text"
                              value={endDate}
                              onChange={(e) => setEndDate(e.target.value)}
                              className="w-full pl-9 pr-3 py-2 bg-white text-[#0c0a09] text-xs font-medium rounded-lg border border-[#e7e5e4] focus:outline-none focus:ring-1 focus:ring-[#0c0a09]"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-[#5e5e5e]">End Time</label>
                          <div className="relative flex items-center">
                            <span className="material-symbols-outlined absolute left-3 text-[18px] text-[#5e5e5e] pointer-events-none">
                              timer
                            </span>
                            <input
                              type="text"
                              value={endTime}
                              onChange={(e) => setEndTime(e.target.value)}
                              className="w-full pl-9 pr-3 py-2 bg-white text-[#0c0a09] text-xs font-medium rounded-lg border border-[#e7e5e4] focus:outline-none focus:ring-1 focus:ring-[#0c0a09]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Contextual Hint Box */}
                      <div className="ml-7 flex items-start gap-2.5 p-3 rounded-lg bg-[#f5f3ef] text-[#5e5e5e] border border-[#e7e5e4]">
                        <span className="material-symbols-outlined text-[18px] text-[#0c0a09] shrink-0 mt-0.5">
                          info
                        </span>
                        <p className="text-xs leading-relaxed">
                          <strong className="text-[#0c0a09] font-semibold">Important:</strong> This controls when customers can purchase the gift card offer. It does not automatically expire gift cards already purchased.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* SECTION 02: VALIDITY DURATION */}
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[#f1edec]">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#5e5e5e] uppercase tracking-widest font-semibold">
                        Section 02
                      </span>
                      <span className="w-1 h-1 rounded-full bg-stone-400"></span>
                      <span className="text-xs text-[#5e5e5e]">Balance Lifetime</span>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">
                      hourglass_bottom
                    </span>
                  </div>

                  <div>
                    <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                      How Long Will Purchased Gift Cards Remain Valid?
                    </h2>
                    <p className="text-xs text-[#5e5e5e] mt-0.5">
                      Establish the redemption period calculated from the moment of customer checkout.
                    </p>
                  </div>

                  {/* Radio Cards Array */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {/* Option 1: Default Settings */}
                    <label
                      className={`p-3.5 rounded-xl cursor-pointer transition-all flex items-start gap-3 border ${
                        validityOption === "default"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="validity_period"
                        value="default"
                        checked={validityOption === "default"}
                        onChange={() => setValidityOption("default")}
                        className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                      />
                      <div>
                        <span className="text-xs font-semibold text-[#0c0a09] block">Use Default Settings</span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5 leading-snug">
                          Follows restaurant organization policy (Never Expires).
                        </span>
                      </div>
                    </label>

                    {/* Option 2: Never Expires */}
                    <label
                      className={`p-3.5 rounded-xl cursor-pointer transition-all flex items-start gap-3 border ${
                        validityOption === "never"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="validity_period"
                        value="never"
                        checked={validityOption === "never"}
                        onChange={() => setValidityOption("never")}
                        className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-[#0c0a09] block">Never Expires</span>
                          <span className="text-[9px] bg-[#eae1da] text-[#1f1b17] px-1.5 py-0.5 rounded font-bold uppercase">
                            Standard
                          </span>
                        </div>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5 leading-snug">
                          Recommended standard for hospitality stored-value balances.
                        </span>
                      </div>
                    </label>

                    {/* Option 3: 12 Months */}
                    <label
                      className={`p-3.5 rounded-xl cursor-pointer transition-all flex items-start gap-3 border ${
                        validityOption === "12"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="validity_period"
                        value="12"
                        checked={validityOption === "12"}
                        onChange={() => setValidityOption("12")}
                        className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                      />
                      <div>
                        <span className="text-xs font-semibold text-[#0c0a09] block">12 Months From Purchase</span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5 leading-snug">
                          365 rolling days from the timestamp of customer transaction.
                        </span>
                      </div>
                    </label>

                    {/* Option 4: 24 Months */}
                    <label
                      className={`p-3.5 rounded-xl cursor-pointer transition-all flex items-start gap-3 border ${
                        validityOption === "24"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="validity_period"
                        value="24"
                        checked={validityOption === "24"}
                        onChange={() => setValidityOption("24")}
                        className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                      />
                      <div>
                        <span className="text-xs font-semibold text-[#0c0a09] block">24 Months From Purchase</span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5 leading-snug">
                          730 calendar days for premium extended dining gift runs.
                        </span>
                      </div>
                    </label>

                    {/* Option 5: Custom Validity */}
                    <label
                      className={`sm:col-span-2 p-3.5 rounded-xl cursor-pointer transition-all flex items-start gap-3 border ${
                        validityOption === "custom"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="validity_period"
                        value="custom"
                        checked={validityOption === "custom"}
                        onChange={() => setValidityOption("custom")}
                        className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                      />
                      <div className="flex-1 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="text-xs font-semibold text-[#0c0a09] block">Custom Validity Period</span>
                          <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                            Specify a custom day count duration (e.g., 90 or 180 days).
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            value={customValidityDays}
                            onChange={(e) => setCustomValidityDays(Number(e.target.value) || 0)}
                            disabled={validityOption !== "custom"}
                            className="w-20 px-3 py-1 bg-white text-[#0c0a09] text-xs font-medium rounded-lg border border-[#e7e5e4] text-center"
                          />
                          <span className="text-xs text-[#5e5e5e]">days</span>
                        </div>
                      </div>
                    </label>
                  </div>

                  {/* Dynamic Expiry Preview Callout */}
                  <div className="bg-[#f5f3ef] p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 border border-[#e7e5e4]">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-[#eae1da] text-[#1f1b17] flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[18px]">update</span>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[#0c0a09]">Expiry Calculation Preview</p>
                        <p className="text-xs text-[#5e5e5e]">
                          Purchased on <strong className="text-[#0c0a09]">1 Dec 2026</strong> → Validity{" "}
                          <strong className="text-[#0c0a09]">{getValidityDisplay()}</strong> → Expires on{" "}
                          <strong className="text-[#0c0a09]">
                            {validityOption === "12"
                              ? "1 Dec 2027"
                              : validityOption === "24"
                              ? "1 Dec 2028"
                              : validityOption === "never" || validityOption === "default"
                              ? "No Expiry Date"
                              : `After ${customValidityDays} Days`}
                          </strong>
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 bg-white text-[#5e5e5e] text-[10px] uppercase font-bold tracking-wider rounded border border-[#e7e5e4] self-start md:self-auto">
                      Simulated Rule
                    </span>
                  </div>

                  <p className="text-[11px] text-[#5e5e5e] flex items-center gap-1.5 pt-1">
                    <span className="material-symbols-outlined text-[14px]">gavel</span>
                    Customers can use their remaining gift card balance until the expiry date. Terms are transparently shown at checkout.
                  </p>
                </div>

                {/* SECTION 03: TOTAL QUANTITY */}
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[#f1edec]">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#5e5e5e] uppercase tracking-widest font-semibold">
                        Section 03
                      </span>
                      <span className="w-1 h-1 rounded-full bg-stone-400"></span>
                      <span className="text-xs text-[#5e5e5e]">Inventory Pool</span>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">
                      inventory_2
                    </span>
                  </div>

                  <div>
                    <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                      Total Gift Card Quantity
                    </h2>
                    <p className="text-xs text-[#5e5e5e] mt-0.5">
                      Control issuance limits to prevent liability exposure across seasonal campaigns.
                    </p>
                  </div>

                  <div className="space-y-3 pt-1">
                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-xl cursor-pointer transition-all border ${
                        quantityType === "unlimited"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="card_quantity"
                        value="unlimited"
                        checked={quantityType === "unlimited"}
                        onChange={() => setQuantityType("unlimited")}
                        className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                      />
                      <div>
                        <span className="text-xs font-semibold text-[#0c0a09] block">Unlimited Gift Cards</span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                          Allow continuous purchases during the active offer window without ceiling.
                        </span>
                      </div>
                    </label>

                    {/* Limited Quantity */}
                    <div
                      className={`p-4 rounded-xl border transition-all space-y-4 ${
                        quantityType === "limited"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4]"
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="radio"
                          name="card_quantity"
                          value="limited"
                          checked={quantityType === "limited"}
                          onChange={() => setQuantityType("limited")}
                          className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                        />
                        <div className="flex-1">
                          <span className="text-xs font-semibold text-[#0c0a09] block">Limited Quantity</span>
                          <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                            Cease sales automatically once total threshold is reached.
                          </span>
                        </div>
                      </label>

                      <div className="pl-7 max-w-sm">
                        <label className="block text-xs font-medium text-[#5e5e5e] mb-1.5">
                          Total Quantity Limit
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type="number"
                            value={totalQuantity}
                            onChange={(e) => setTotalQuantity(Number(e.target.value) || 0)}
                            className="w-full pl-3.5 pr-16 py-2 bg-white text-[#0c0a09] text-xs font-medium rounded-lg border border-[#e7e5e4] focus:outline-none focus:ring-1 focus:ring-[#0c0a09]"
                          />
                          <span className="absolute right-3.5 text-[#5e5e5e] text-xs pointer-events-none">
                            cards
                          </span>
                        </div>
                      </div>

                      {/* Inventory Bar Widget */}
                      <div className="ml-7 p-4 bg-white rounded-xl border border-[#e7e5e4] space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#5e5e5e]">Inventory Capacity Tracker</span>
                          <span className="font-bold text-[#0c0a09]">{totalQuantity} Available</span>
                        </div>
                        <div className="w-full h-2 bg-[#f5f3ef] rounded-full overflow-hidden">
                          <div className="h-full bg-[#0c0a09] rounded-full" style={{ width: "100%" }}></div>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#5e5e5e] pt-1">
                          <span>Total Cap: <strong className="text-[#0c0a09]">{totalQuantity}</strong></span>
                          <span>Issued / Sold: <strong className="text-[#0c0a09]">0</strong></span>
                          <span>Remaining: <strong className="text-emerald-700">{totalQuantity}</strong></span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* SECTION 04: CUSTOMER PURCHASE LIMIT */}
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[#f1edec]">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#5e5e5e] uppercase tracking-widest font-semibold">
                        Section 04
                      </span>
                      <span className="w-1 h-1 rounded-full bg-stone-400"></span>
                      <span className="text-xs text-[#5e5e5e]">Guest Capping</span>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">
                      person_pin
                    </span>
                  </div>

                  <div>
                    <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                      Customer Purchase Limit
                    </h2>
                    <p className="text-xs text-[#5e5e5e] mt-0.5">
                      Prevent bulk hoarding and resale by restricting per-guest allocation.
                    </p>
                  </div>

                  <div className="space-y-3 pt-1">
                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-xl cursor-pointer transition-all border ${
                        purchaseCapType === "unlimited"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="purchase_cap"
                        value="unlimited"
                        checked={purchaseCapType === "unlimited"}
                        onChange={() => setPurchaseCapType("unlimited")}
                        className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                      />
                      <div>
                        <span className="text-xs font-semibold text-[#0c0a09] block">No Limit</span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                          Guests may purchase as many cards as they wish per transaction.
                        </span>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-xl cursor-pointer transition-all border ${
                        purchaseCapType === "one"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="purchase_cap"
                        value="one"
                        checked={purchaseCapType === "one"}
                        onChange={() => setPurchaseCapType("one")}
                        className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                      />
                      <div>
                        <span className="text-xs font-semibold text-[#0c0a09] block">
                          One Gift Card Per Customer
                        </span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                          Strict single-card allocation suitable for special dining promotions.
                        </span>
                      </div>
                    </label>

                    {/* Set Maximum */}
                    <div
                      className={`p-4 rounded-xl border transition-all space-y-3 ${
                        purchaseCapType === "max"
                          ? "bg-[#faf8f5] border-[#0c0a09] shadow-xs"
                          : "bg-white border-[#e7e5e4]"
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="radio"
                          name="purchase_cap"
                          value="max"
                          checked={purchaseCapType === "max"}
                          onChange={() => setPurchaseCapType("max")}
                          className="mt-1 w-4 h-4 accent-[#0c0a09] cursor-pointer"
                        />
                        <div className="flex-1">
                          <span className="text-xs font-semibold text-[#0c0a09] block">
                            Set Maximum Per Customer
                          </span>
                          <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                            Allow multi-card purchases up to an absolute volume ceiling.
                          </span>
                        </div>
                      </label>

                      <div className="pl-7 max-w-sm space-y-2">
                        <label className="block text-xs font-medium text-[#5e5e5e]">
                          Maximum Cards Allowed
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type="number"
                            value={maxPerCustomer}
                            onChange={(e) => setMaxPerCustomer(Number(e.target.value) || 0)}
                            className="w-full pl-3.5 pr-28 py-2 bg-white text-[#0c0a09] text-xs font-medium rounded-lg border border-[#e7e5e4] focus:outline-none focus:ring-1 focus:ring-[#0c0a09]"
                          />
                          <span className="absolute right-3.5 text-[#5e5e5e] text-xs pointer-events-none">
                            per customer
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5e5e5e] flex items-center gap-1.5 pt-1">
                          <span className="material-symbols-outlined text-[14px] text-emerald-600">
                            verified_user
                          </span>
                          Customers are verified and tracked via registered mobile number (+91).
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* SECTION 05: CUSTOMER NOTIFICATIONS */}
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[#f1edec]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] text-[#5e5e5e] uppercase tracking-widest font-semibold">
                        Section 05
                      </span>
                      <span className="w-1 h-1 rounded-full bg-stone-400"></span>
                      <span className="text-xs text-[#5e5e5e]">Guest Messaging</span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[#eae1da] text-[#1f1b17] border border-[#e7e5e4]">
                        Coming Soon
                      </span>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-[#5e5e5e]">
                      notifications_active
                    </span>
                  </div>

                  <div>
                    <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                      Automated Guest Alerts &amp; Notifications
                    </h2>
                    <p className="text-xs text-[#5e5e5e] mt-0.5">
                      Configured omnichannel triggers sent instantly through connected restaurant relays.
                    </p>
                  </div>

                  {/* Notification Toggles Group */}
                  <div className="space-y-2 pt-1 opacity-70">
                    {/* Toggle 1 */}
                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <div className="pr-4">
                        <span className="text-xs font-semibold text-[#0c0a09] block">
                          Gift Card Purchase Confirmation
                        </span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                          Sent immediately to purchaser with official tax invoice &amp; digital pass.
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={notifyPurchase}
                        onClick={() => setNotifyPurchase(!notifyPurchase)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
                          notifyPurchase ? "bg-[#0c0a09]" : "bg-stone-300"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                            notifyPurchase ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Toggle 2 */}
                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <div className="pr-4">
                        <span className="text-xs font-semibold text-[#0c0a09] block">
                          Gift Card Sent to Recipient
                        </span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                          Delivery alert featuring personalized dining note &amp; Apple Wallet pass link.
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={notifyRecipient}
                        onClick={() => setNotifyRecipient(!notifyRecipient)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
                          notifyRecipient ? "bg-[#0c0a09]" : "bg-stone-300"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                            notifyRecipient ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Toggle 3 */}
                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <div className="pr-4">
                        <span className="text-xs font-semibold text-[#0c0a09] block">
                          Successful Redemption Notification
                        </span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                          Real-time debit receipt showing meal deduction, remaining balance &amp; store location.
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={notifyRedemption}
                        onClick={() => setNotifyRedemption(!notifyRedemption)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
                          notifyRedemption ? "bg-[#0c0a09]" : "bg-stone-300"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                            notifyRedemption ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Toggle 4 */}
                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <div className="pr-4">
                        <span className="text-xs font-semibold text-[#0c0a09] block">
                          Remaining Balance Notification
                        </span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                          Monthly summary digest and post-meal statement encouraging revisits.
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={notifyBalance}
                        onClick={() => setNotifyBalance(!notifyBalance)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
                          notifyBalance ? "bg-[#0c0a09]" : "bg-stone-300"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                            notifyBalance ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Toggle 5 */}
                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <div className="pr-4">
                        <span className="text-xs font-semibold text-[#0c0a09] block">
                          Gift Card Expiry Reminder
                        </span>
                        <span className="text-[11px] text-[#5e5e5e] block mt-0.5">
                          Proactive guest alerts dispatched 30 days, 7 days, and 24 hours prior to expiration.
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={notifyExpiry}
                        onClick={() => setNotifyExpiry(!notifyExpiry)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
                          notifyExpiry ? "bg-[#0c0a09]" : "bg-stone-300"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                            notifyExpiry ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Connected Dispatch Status Bar */}
                  <div className="mt-3 p-4 bg-[#f5f3ef] rounded-xl border border-[#e7e5e4] space-y-2 opacity-70">
                    <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold block">
                      Connected Dispatch Channels
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
                      <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-[#e7e5e4]">
                        <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0"></span>
                        <span className="font-medium text-[#0c0a09] truncate">WhatsApp API</span>
                        <span className="material-symbols-outlined text-[14px] text-emerald-600 ml-auto">
                          check_circle
                        </span>
                      </div>
                      <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-[#e7e5e4]">
                        <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0"></span>
                        <span className="font-medium text-[#0c0a09] truncate">SMS (Twilio)</span>
                        <span className="material-symbols-outlined text-[14px] text-emerald-600 ml-auto">
                          check_circle
                        </span>
                      </div>
                      <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-[#e7e5e4]">
                        <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0"></span>
                        <span className="font-medium text-[#0c0a09] truncate">Email (SendGrid)</span>
                        <span className="material-symbols-outlined text-[14px] text-emerald-600 ml-auto">
                          check_circle
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4 CONTENT: REVIEW & PUBLISH */}
            {currentStep === 4 && (
              <div className="space-y-6">
                {/* SECTION 01: Gift Card Details */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#f1edec]">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-bold">
                        SECTION 01
                      </span>
                      <span className="text-[#e7e5e4]">/</span>
                      <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                        Gift Card Details
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="text-xs font-semibold text-[#5e5e5e] hover:text-[#0c0a09] flex items-center gap-1 transition-colors cursor-pointer px-2.5 py-1 rounded-lg hover:bg-[#faf8f5] border border-transparent hover:border-[#e7e5e4]"
                    >
                      <span className="material-symbols-outlined text-[16px]">edit</span>
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-1">
                      <p className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                        Card Name
                      </p>
                      <p className="text-sm font-semibold text-[#0c0a09]">{giftCardName}</p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                        Instrument Type
                      </p>
                      <p className="text-sm font-semibold text-[#0c0a09]">
                        Prepaid Stored-Value Gift Card
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                        Template Visual Design
                      </p>
                      <p className="text-sm font-semibold text-[#0c0a09] flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#0c0a09] inline-block"></span>
                        {theme === "classic"
                          ? "Classic Luxury (Cream & Noir)"
                          : theme === "premium"
                          ? "Noir Prestige (Deep Black & Gold)"
                          : "Celebration Grandeur (Crimson & Amber)"}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                        Target Audience Eligibility
                      </p>
                      <p className="text-sm font-semibold text-[#0c0a09]">
                        {purchaserEligibility === "everyone"
                          ? "Everyone (Unrestricted)"
                          : "Selected Customers Only"}
                      </p>
                    </div>

                    <div className="space-y-1 md:col-span-2">
                      <p className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                        Gifting Capability
                      </p>
                      <p className="text-xs sm:text-sm text-[#0c0a09] leading-relaxed">
                        {giftingMode === "both"
                          ? "Available — Purchasers can buy for personal balance or send as a digital gift with customized note and scheduled delivery."
                          : giftingMode === "someone"
                          ? "Gift to Someone Else — Purchasers can deliver directly to recipient with custom note and scheduled dispatch."
                          : "Personal Use Only — Purchasers buy for their own dining stored balance."}
                      </p>
                    </div>

                    <div className="space-y-1 md:col-span-2 bg-[#faf8f5] p-3 rounded-xl border border-[#e7e5e4]">
                      <p className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                        Public Description
                      </p>
                      <p className="text-xs sm:text-sm text-[#0c0a09] italic leading-relaxed">
                        &ldquo;{description}&rdquo;
                      </p>
                    </div>
                  </div>
                </div>

                {/* SECTION 02: Gift Card Value & Economics */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#f1edec]">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-bold">
                        SECTION 02
                      </span>
                      <span className="text-[#e7e5e4]">/</span>
                      <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                        Gift Card Value &amp; Economics
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(2)}
                      className="text-xs font-semibold text-[#5e5e5e] hover:text-[#0c0a09] flex items-center gap-1 transition-colors cursor-pointer px-2.5 py-1 rounded-lg hover:bg-[#faf8f5] border border-transparent hover:border-[#e7e5e4]"
                    >
                      <span className="material-symbols-outlined text-[16px]">edit</span>
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-4 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] space-y-1">
                      <p className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                        Customer Pays
                      </p>
                      <p className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                        {formatINR(customerPays)}
                      </p>
                      <p className="text-[11px] text-[#5e5e5e]">Net upfront settlement</p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] space-y-1">
                      <p className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                        Total Stored Value
                      </p>
                      <p className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                        {formatINR(denomination)}
                      </p>
                      <p className="text-[11px] text-[#5e5e5e]">Available customer balance</p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#eae1da] border border-[#e7e5e4] space-y-1">
                      <p className="text-[11px] uppercase tracking-wider text-[#1f1b17] font-semibold">
                        Extra Value Bonus
                      </p>
                      <p className="font-garamond text-xl sm:text-2xl font-bold text-[#0c0a09]">
                        +{formatINR(extraValue)}
                      </p>
                      <p className="text-[11px] text-[#4a4643]">{bonusPercent}% bonus added by house</p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#f5f3ef] border border-[#e7e5e4] flex items-start gap-3">
                    <span className="material-symbols-outlined text-[#0c0a09] text-[20px] mt-0.5 shrink-0">
                      account_balance_wallet
                    </span>
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[#0c0a09]">Balance Mechanism</p>
                      <p className="text-xs text-[#5e5e5e] leading-relaxed">
                        Liquid Prepaid Money • Multi-visit carry-forward enabled • Zero spending minimums per transaction. Automatic balance adjustment post invoice printing.
                      </p>
                    </div>
                  </div>
                </div>

                {/* SECTION 03 & 04: Validity & Quantity Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                  {/* Validity */}
                  <div className="bg-white rounded-2xl p-5 border border-[#e7e5e4] shadow-xs space-y-3.5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-2.5 border-b border-[#f1edec]">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-bold">
                            SECTION 03
                          </span>
                          <span className="text-[#e7e5e4]">/</span>
                          <h2 className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">
                            Dates &amp; Validity
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCurrentStep(3)}
                          className="text-xs font-semibold text-[#5e5e5e] hover:text-[#0c0a09] transition-colors cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="space-y-3 pt-2">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                            Purchase Window
                          </p>
                          <p className="text-xs sm:text-sm font-bold text-[#0c0a09] mt-0.5">
                            {scheduleType === "immediate"
                              ? "Immediate Launch (Continuous Sales)"
                              : `${startDate}, ${startTime} – ${endDate}, ${endTime}`}
                          </p>
                          <p className="text-[11px] text-[#5e5e5e]">
                            {scheduleType === "immediate"
                              ? "Always active"
                              : "31 Days availability duration"}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                            Validity Duration
                          </p>
                          <p className="text-xs sm:text-sm font-bold text-[#0c0a09] mt-0.5">
                            {getValidityDisplay()}
                          </p>
                          <p className="text-[11px] text-[#5e5e5e]">
                            Rolling expiry per pass issuance
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="p-2.5 bg-[#faf8f5] rounded-xl border border-[#e7e5e4] text-[11px] text-[#5e5e5e] leading-relaxed">
                      Remaining balance redeemable until validity date; auto-reminders sent 30 &amp; 7 days before deadline.
                    </div>
                  </div>

                  {/* Quantity & Purchase Limits */}
                  <div className="bg-white rounded-2xl p-5 border border-[#e7e5e4] shadow-xs space-y-3.5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between pb-2.5 border-b border-[#f1edec]">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-bold">
                            SECTION 04
                          </span>
                          <span className="text-[#e7e5e4]">/</span>
                          <h2 className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">
                            Quantity &amp; Limits
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCurrentStep(3)}
                          className="text-xs font-semibold text-[#5e5e5e] hover:text-[#0c0a09] transition-colors cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="space-y-2.5 pt-2">
                        <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-between">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                              Total Pool Quantity
                            </p>
                            <p className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                              {quantityType === "unlimited" ? "Unlimited Cards" : `${totalQuantity} Cards`}
                            </p>
                          </div>
                          <span className="material-symbols-outlined text-[24px] text-[#5e5e5e]">
                            inventory_2
                          </span>
                        </div>

                        <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center justify-between">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold">
                              Per-Customer Cap
                            </p>
                            <p className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                              {purchaseCapType === "unlimited"
                                ? "No Limit"
                                : purchaseCapType === "one"
                                ? "Max 1 Card"
                                : `Max ${maxPerCustomer} Cards`}
                            </p>
                          </div>
                          <span className="material-symbols-outlined text-[24px] text-[#5e5e5e]">
                            person_check
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-[11px] text-[#5e5e5e] leading-relaxed">
                      Enforced by verified mobile OTP at checkout terminal &amp; web store.
                    </p>
                  </div>
                </div>

                {/* SECTION 05: Customer Notifications */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#f1edec]">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-bold">
                        SECTION 05
                      </span>
                      <span className="text-[#e7e5e4]">/</span>
                      <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                        Customer Notifications
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(3)}
                      className="text-xs font-semibold text-[#5e5e5e] hover:text-[#0c0a09] flex items-center gap-1 transition-colors cursor-pointer px-2.5 py-1 rounded-lg hover:bg-[#faf8f5] border border-transparent hover:border-[#e7e5e4]"
                    >
                      <span className="material-symbols-outlined text-[16px]">edit</span>
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[18px]">chat</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09] truncate">
                          WhatsApp Business
                        </p>
                        <p className="text-[11px] text-[#5e5e5e] truncate">Instant Pass Card</p>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[18px]">sms</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09] truncate">SMS Gateway</p>
                        <p className="text-[11px] text-[#5e5e5e] truncate">Token &amp; Balances</p>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[18px]">mail</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09] truncate">Email Service</p>
                        <p className="text-[11px] text-[#5e5e5e] truncate">PDF Gift Certificate</p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold mb-2">
                      Configured Event Triggers
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-[#f5f3ef] border border-[#e7e5e4] text-[#0c0a09] text-[11px] font-semibold">
                        1. Purchase Confirmation
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-[#f5f3ef] border border-[#e7e5e4] text-[#0c0a09] text-[11px] font-semibold">
                        2. Recipient Gift Pass Delivery
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-[#f5f3ef] border border-[#e7e5e4] text-[#0c0a09] text-[11px] font-semibold">
                        3. Debit Deduction Receipt
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-[#f5f3ef] border border-[#e7e5e4] text-[#0c0a09] text-[11px] font-semibold">
                        4. Balance Rollover Digest
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-[#f5f3ef] border border-[#e7e5e4] text-[#0c0a09] text-[11px] font-semibold">
                        5. 30-Day Expiry Reminder
                      </span>
                    </div>
                  </div>
                </div>

                {/* SECTION 07: Final Validation Checklist */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#f1edec]">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-bold">
                        SECTION 07
                      </span>
                      <span className="text-[#e7e5e4]">/</span>
                      <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                        Final Validation Checklist
                      </h2>
                    </div>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#eae1da] text-[#1f1b17]">
                      8 / 8 READY
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="material-symbols-outlined text-[18px] text-[#0c0a09] mt-0.5 font-bold">
                        check
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09]">Gift card name added</p>
                        <p className="text-[11px] text-[#5e5e5e] truncate">{giftCardName}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="material-symbols-outlined text-[18px] text-[#0c0a09] mt-0.5 font-bold">
                        check
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09]">Payment configured</p>
                        <p className="text-[11px] text-[#5e5e5e]">{formatINR(customerPays)} collection</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="material-symbols-outlined text-[18px] text-[#0c0a09] mt-0.5 font-bold">
                        check
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09]">Stored value set</p>
                        <p className="text-[11px] text-[#5e5e5e]">{formatINR(denomination)} credit face</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="material-symbols-outlined text-[18px] text-[#0c0a09] mt-0.5 font-bold">
                        check
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09]">Redemption channels</p>
                        <p className="text-[11px] text-[#5e5e5e]">POS &amp; QR Ordering active</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="material-symbols-outlined text-[18px] text-[#0c0a09] mt-0.5 font-bold">
                        check
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09]">Order types approved</p>
                        <p className="text-[11px] text-[#5e5e5e]">Dine-in, Takeaway, Delivery</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="material-symbols-outlined text-[18px] text-[#0c0a09] mt-0.5 font-bold">
                        check
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09]">Restaurant branches</p>
                        <p className="text-[11px] text-[#5e5e5e]">3 active outlets enrolled</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="material-symbols-outlined text-[18px] text-[#0c0a09] mt-0.5 font-bold">
                        check
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09]">Purchase window</p>
                        <p className="text-[11px] text-[#5e5e5e]">
                          {scheduleType === "immediate" ? "Immediate Launch" : `${startDate} – ${endDate}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="material-symbols-outlined text-[18px] text-[#0c0a09] mt-0.5 font-bold">
                        check
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0c0a09]">Card validity rule</p>
                        <p className="text-[11px] text-[#5e5e5e] truncate">{getValidityDisplay()}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Sticky Summary Column (4 cols on desktop) */}
          <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
            {/* Step 4 Dedicated Live Pass Simulation and Summary Metrics */}
            {currentStep === 4 ? (
              <div className="space-y-4">
                <div className="bg-white p-5 rounded-2xl border border-[#e7e5e4] shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[#f1edec]">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-bold">
                        SECTION 06
                      </p>
                      <h2 className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">
                        Live Pass Simulation
                      </h2>
                    </div>
                    <span className="text-[10px] font-semibold text-[#5e5e5e] bg-[#f5f3ef] border border-[#e7e5e4] px-2 py-0.5 rounded">
                      Digital Mobile Wallet Spec
                    </span>
                  </div>

                  {/* Luxury Physical/Digital Card Mockup */}
                  <div className="relative w-full rounded-2xl bg-[#0c0a09] text-white p-5 overflow-hidden shadow-xl aspect-[1.586/1] flex flex-col justify-between border border-stone-800">
                    {/* Subtle Ambient Layers */}
                    <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-stone-700/20 blur-2xl pointer-events-none"></div>
                    <div className="absolute -left-12 -bottom-12 w-48 h-48 rounded-full bg-stone-800/30 blur-xl pointer-events-none"></div>

                    {/* Card Top Row */}
                    <div className="relative z-10 flex items-start justify-between">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-stone-400">
                          <span className="material-symbols-outlined text-[16px]">local_dining</span>
                          <span className="text-[9px] uppercase tracking-widest font-bold">
                            GTS RESTAURANT • PREST
                          </span>
                        </div>
                        <h3 className="font-garamond text-lg sm:text-xl font-bold tracking-tight text-white uppercase">
                          {giftCardName || "ROYAL DINING GIFT CARD"}
                        </h3>
                      </div>
                      <div className="text-right">
                        <span className="px-2.5 py-0.5 rounded bg-[#eae1da] text-[#1f1b17] text-[10px] font-bold tracking-wider uppercase">
                          STORED VALUE
                        </span>
                      </div>
                    </div>

                    {/* Card Middle Content */}
                    <div className="relative z-10 my-auto py-1">
                      <div className="flex items-baseline gap-2">
                        <span className="font-garamond text-2xl sm:text-3xl font-bold tracking-tight text-white">
                          {formatINR(denomination)}
                        </span>
                        <span className="text-xs text-stone-400 font-mono">
                          (Customer Paid {formatINR(customerPays)})
                        </span>
                      </div>
                      <p className="text-xs text-stone-300 line-clamp-1 italic mt-1 font-garamond">
                        &ldquo;{description}&rdquo;
                      </p>
                    </div>

                    {/* Card Bottom Barcode / QR Simulation */}
                    <div className="relative z-10 pt-2 flex items-end justify-between border-t border-white/10">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-stone-400 text-[11px]">
                          <span className="material-symbols-outlined text-[14px]">calendar_today</span>
                          <span>Valid: {getValidityDisplay()}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-stone-400 text-[11px]">
                          <span className="material-symbols-outlined text-[14px]">storefront</span>
                          <span>Main, Satellite &amp; Central Branches</span>
                        </div>
                      </div>

                      {/* Barcode / QR Graphic Simulation */}
                      <div className="flex flex-col items-center bg-white p-1 rounded-lg shrink-0 shadow">
                        <svg className="text-[#0c0a09]" fill="none" height="38" viewBox="0 0 44 44" width="38">
                          <rect fill="white" height="44" width="44" />
                          <rect fill="currentColor" height="12" rx="2" width="12" x="4" y="4" />
                          <rect fill="white" height="8" rx="1" width="8" x="6" y="6" />
                          <rect fill="currentColor" height="4" width="4" x="8" y="8" />
                          <rect fill="currentColor" height="12" rx="2" width="12" x="28" y="4" />
                          <rect fill="white" height="8" rx="1" width="8" x="30" y="6" />
                          <rect fill="currentColor" height="4" width="4" x="32" y="8" />
                          <rect fill="currentColor" height="12" rx="2" width="12" x="4" y="28" />
                          <rect fill="white" height="8" rx="1" width="8" x="6" y="30" />
                          <rect fill="currentColor" height="4" width="4" x="8" y="32" />
                          <circle cx="22" cy="10" fill="currentColor" r="2" />
                          <circle cx="22" cy="22" fill="currentColor" r="2.5" />
                          <circle cx="10" cy="22" fill="currentColor" r="2" />
                          <circle cx="34" cy="22" fill="currentColor" r="2" />
                          <circle cx="22" cy="34" fill="currentColor" r="2" />
                          <circle cx="28" cy="28" fill="currentColor" r="2" />
                          <circle cx="38" cy="38" fill="currentColor" r="2" />
                          <circle cx="34" cy="32" fill="currentColor" r="1.5" />
                        </svg>
                        <span className="text-[8px] font-mono text-[#0c0a09] font-bold mt-0.5 tracking-tighter">
                          GC-88219
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-[#5e5e5e] text-[18px] shrink-0 mt-0.5">
                      verified_user
                    </span>
                    <p className="text-[11px] text-[#5e5e5e] leading-relaxed">
                      Unique bearer token and cryptographic QR pass generated automatically upon customer payment settlement. Compatible with Apple Wallet &amp; Google Pay pass format.
                    </p>
                  </div>

                  {/* Secondary Summary Metrics */}
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="p-3 rounded-xl bg-[#f5f3ef] border border-[#e7e5e4] space-y-1">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold block">
                        Max Potential Gross
                      </span>
                      <p className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">
                        {formatINR(quantityType === "unlimited" ? customerPays * 100 : customerPays * totalQuantity)}
                      </p>
                      <p className="text-[10px] text-[#5e5e5e]">
                        {quantityType === "unlimited" ? "100" : totalQuantity} × {formatINR(customerPays)} collection
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-[#f5f3ef] border border-[#e7e5e4] space-y-1">
                      <span className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold block">
                        Max Stored Liability
                      </span>
                      <p className="font-garamond text-base sm:text-lg font-bold text-[#0c0a09]">
                        {formatINR(quantityType === "unlimited" ? denomination * 100 : denomination * totalQuantity)}
                      </p>
                      <p className="text-[10px] text-[#5e5e5e]">
                        {quantityType === "unlimited" ? "100" : totalQuantity} × {formatINR(denomination)} credit
                      </p>
                    </div>
                  </div>

                  {/* Experience Context Banner */}
                  <div className="relative rounded-xl overflow-hidden shadow-xs h-36 bg-[#1f1b17] border border-[#e7e5e4]">
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0c0a09]/95 via-[#0c0a09]/40 to-transparent z-10 flex items-end p-3.5">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-amber-300 text-[18px]">workspace_premium</span>
                        <p className="text-white text-xs font-medium">
                          Customer Dining Experience Guaranteed at GTS Restaurant Group
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : currentStep === 3 ? (
              <div className="space-y-4">
                <div className="bg-white p-5 rounded-2xl border border-[#e7e5e4] shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[#f1edec]">
                    <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-semibold">
                      Live Configuration
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-[#f5f3ef] text-[#0c0a09]">
                      Step 3 of 4
                    </span>
                  </div>

                  <div>
                    <h3 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                      Dates &amp; Limits Summary
                    </h3>
                    <p className="text-xs text-[#5e5e5e] mt-0.5">Real-time parameters for this gift card run.</p>
                  </div>

                  {/* Parameter Stack */}
                  <div className="space-y-2.5 pt-1">
                    {/* Window */}
                    <div className="p-3 bg-[#faf8f5] rounded-xl border border-[#e7e5e4] space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#5e5e5e]">Purchase Window</span>
                        <span className="text-[10px] font-bold uppercase text-[#0c0a09] bg-[#f5f3ef] px-2 py-0.5 rounded">
                          {scheduleType === "immediate" ? "Immediate" : "31 Days Active"}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#0c0a09]">
                        {scheduleType === "immediate" ? "Starts immediately upon publish" : `${startDate} – ${endDate}`}
                      </p>
                      <p className="text-[11px] text-[#5e5e5e]">
                        {scheduleType === "immediate" ? "Continuous sales" : `Begins ${startTime} • Concludes ${endTime}`}
                      </p>
                    </div>

                    {/* Validity */}
                    <div className="p-3 bg-[#faf8f5] rounded-xl border border-[#e7e5e4] space-y-1">
                      <span className="text-xs font-medium text-[#5e5e5e] block">Card Validity</span>
                      <p className="text-xs font-bold text-[#0c0a09]">{getValidityDisplay()}</p>
                      <p className="text-[11px] text-[#5e5e5e]">Rolling duration from timestamp of guest purchase</p>
                    </div>

                    {/* Pool & Quota */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-3 bg-[#faf8f5] rounded-xl border border-[#e7e5e4] space-y-1">
                        <span className="text-[11px] font-medium text-[#5e5e5e] block">Total Pool</span>
                        <p className="text-base sm:text-lg font-bold text-[#0c0a09]">
                          {quantityType === "unlimited" ? "Unlimited" : totalQuantity}
                        </p>
                        <p className="text-[10px] text-[#5e5e5e] truncate">Cards allowed</p>
                      </div>

                      <div className="p-3 bg-[#faf8f5] rounded-xl border border-[#e7e5e4] space-y-1">
                        <span className="text-[11px] font-medium text-[#5e5e5e] block">Per-Guest Cap</span>
                        <p className="text-base sm:text-lg font-bold text-[#0c0a09]">
                          {purchaseCapType === "unlimited" ? "None" : purchaseCapType === "one" ? "1" : maxPerCustomer}
                        </p>
                        <p className="text-[10px] text-[#5e5e5e] truncate">Max per phone</p>
                      </div>
                    </div>

                    {/* Messaging */}
                    <div className="p-3 bg-[#faf8f5] rounded-xl border border-[#e7e5e4] space-y-1">
                      <span className="text-xs font-medium text-[#5e5e5e] block">Guest Communications</span>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                        <span className="text-xs font-semibold text-[#0c0a09]">5 Triggers Active</span>
                      </div>
                      <p className="text-[11px] text-[#5e5e5e]">WhatsApp, SMS &amp; Email synced</p>
                    </div>

                    {/* Status Indicator */}
                    <div className="p-3 bg-[#f5f3ef] rounded-xl border border-[#e7e5e4] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">
                          schedule_send
                        </span>
                        <span className="text-xs font-semibold text-[#0c0a09]">
                          {scheduleType === "immediate" ? "Immediate Launch" : "Scheduled Issuance"}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-[#0c0a09] uppercase tracking-wider">
                        {scheduleType === "immediate" ? "Live" : startDate}
                      </span>
                    </div>
                  </div>

                  {/* Mini Decorative Pass Preview */}
                  <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#1C1917] via-[#24211E] to-[#12100E] p-4 text-white flex flex-col justify-between shadow-md">
                    <div className="flex items-center justify-between text-white/70">
                      <span className="text-[9px] uppercase tracking-widest text-amber-200">
                        PREST Pass Passbook
                      </span>
                      <span className="material-symbols-outlined text-[16px]">qr_code_2</span>
                    </div>
                    <div className="my-3">
                      <p className="font-garamond text-sm font-bold text-white italic">
                        {giftCardName || "Royal Dining Gift Card"}
                      </p>
                      <p className="text-[10px] text-white/60">Winter Gastronomy Tasting Experience</p>
                    </div>
                    <div className="flex items-center justify-between text-[10px] pt-1 border-t border-white/10 text-white/80">
                      <span>Pool #2026-X4</span>
                      <span className="font-bold text-amber-300">
                        {quantityType === "unlimited" ? "Unlimited Units" : `${totalQuantity} Units`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Regulatory Pill */}
                <div className="p-3.5 bg-white rounded-xl border border-[#e7e5e4] flex items-start gap-3 shadow-2xs">
                  <span className="material-symbols-outlined text-[20px] text-[#5e5e5e] shrink-0 mt-0.5">
                    shield
                  </span>
                  <div className="space-y-0.5">
                    <span className="text-xs font-semibold text-[#0c0a09] block">Regulatory Compliance</span>
                    <p className="text-[11px] text-[#5e5e5e] leading-relaxed">
                      Stored-value instruments adhere to Reserve Bank directives for non-reloadable closed-loop restaurant cards.
                    </p>
                  </div>
                </div>
              </div>
            ) : currentStep === 2 ? (
              /* Step 2 Dedicated Luxury Card Visualizer */
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-sm flex flex-col gap-4">
                {/* Live Preview Header */}
                <div className="flex items-center justify-between pb-1 border-b border-[#f1edec]">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse"></span>
                    <span className="text-[10px] uppercase tracking-wider text-[#0c0a09] font-bold">
                      Real-time Rendering • Live Gift Card Preview
                    </span>
                  </div>
                  <span className="text-[11px] text-[#5e5e5e]">Connected</span>
                </div>

                {/* Luxury Digital Gift Card Visualizer */}
                <div className="relative w-full aspect-[1.58/1] rounded-2xl bg-gradient-to-br from-[#1C1917] via-[#24211E] to-[#12100E] p-5 sm:p-6 text-white shadow-xl overflow-hidden flex flex-col justify-between select-none">
                  <div className="absolute -right-8 -top-8 w-44 h-44 rounded-full bg-white/5 blur-2xl pointer-events-none"></div>
                  <div className="absolute left-1/3 bottom-0 w-52 h-52 rounded-full bg-amber-700/10 blur-3xl pointer-events-none"></div>

                  <div className="absolute right-4 bottom-3 opacity-10 pointer-events-none">
                    <svg fill="none" height="120" stroke="currentColor" strokeWidth="1" viewBox="0 0 24 24" width="120">
                      <circle cx="12" cy="12" r="10"></circle>
                      <polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9"></polygon>
                    </svg>
                  </div>

                  <div className="flex items-start justify-between relative z-10">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[15px] text-amber-200/90">
                          workspace_premium
                        </span>
                        <span className="text-[10px] uppercase tracking-widest text-amber-100/90 font-bold">
                          {giftCardName || "Royal Gift Card"}
                        </span>
                      </div>
                      <p className="text-[9px] tracking-wider uppercase text-white/50">
                        GTS Restaurant Group
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md text-[10px] font-bold tracking-wider uppercase text-amber-200">
                      EXTRA VALUE {formatINR(extraValue)}
                    </span>
                  </div>

                  <div className="my-auto relative z-10 py-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[10px] uppercase tracking-widest text-white/60">Pay</span>
                      <span className="font-garamond text-base sm:text-lg text-white/90 font-bold">
                        {formatINR(customerPays)}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-[10px] uppercase tracking-widest text-white/60">Get</span>
                      <span className="font-garamond text-2xl sm:text-3xl font-bold tracking-tight text-white">
                        {formatINR(denomination)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between relative z-10 pt-2 text-white/70 border-t border-white/10">
                    <div className="space-y-0.5">
                      <p className="text-[9px] tracking-widest text-white/40 uppercase font-mono">
                        Prepaid Pass ID
                      </p>
                      <p className="text-[10px] tracking-wider text-white/80 font-mono">
                        PRST • 8820 • 4911
                      </p>
                    </div>
                    <div className="flex items-center gap-1 text-white/60">
                      <span className="material-symbols-outlined text-[16px]">contactless</span>
                      <span className="text-[10px] uppercase tracking-wider">Pass Vault</span>
                    </div>
                  </div>
                </div>

                {/* Card Specifications Breakdown List */}
                <div className="space-y-2 pt-1">
                  <span className="text-[10px] uppercase tracking-widest text-[#5e5e5e] font-bold">
                    Card Specifications
                  </span>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="text-[#5e5e5e] font-medium">Original Gift Card Value</span>
                      <span className="font-semibold text-[#0c0a09]">{formatINR(denomination)}</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="text-[#5e5e5e] font-medium">Customer Contribution</span>
                      <span className="font-semibold text-[#0c0a09]">
                        {formatINR(customerPays)} ({customerPercent}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="text-[#5e5e5e] font-medium">Restaurant Extra Bonus</span>
                      <span className="font-semibold text-emerald-700">
                        {formatINR(extraValue)} ({restaurantPercent}%)
                      </span>
                    </div>
                    <div className="py-2 px-3 rounded-lg bg-[#faf8f5] border border-[#e7e5e4] flex flex-col gap-0.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[#5e5e5e] font-medium">Remaining Balance Behaviour</span>
                        <span className="font-semibold text-[#0c0a09]">Automatic Multi-Visit Rollover</span>
                      </div>
                      <span className="text-[10px] text-[#5e5e5e]">
                        Full drawdown allowable, no per-order check cap
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-[#faf8f5] border border-[#e7e5e4]">
                      <span className="text-[#5e5e5e] font-medium">Validity Term</span>
                      <span className="font-semibold text-[#0c0a09]">{getValidityDisplay()}</span>
                    </div>
                  </div>
                </div>

                {/* Cash Instrument Assurance Callout */}
                <div className="p-3.5 rounded-xl bg-[#f5f3ef] border border-[#e7e5e4] flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[#0c0a09] text-[20px] shrink-0 mt-0.5">
                    shield
                  </span>
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-[#0c0a09]">Cash Instrument Assurance</p>
                    <p className="text-[11px] text-[#5e5e5e] leading-relaxed">
                      Prepaid Cash Instrument • No minimum bill restrictions • Usable at POS &amp; Table QR checkout.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              /* Step 1/4 Luxury Card Preview */
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-md relative overflow-hidden transition-all duration-300">
                <div className="flex items-center justify-between pb-2 border-b border-[#f1edec] mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse"></span>
                    <span className="text-[10px] uppercase tracking-wider text-[#0c0a09] font-bold">
                      Live Gift Card Preview • Step {currentStep} of 4
                    </span>
                  </div>
                  <span className="text-[11px] text-[#5e5e5e]">Connected</span>
                </div>

                {/* Card Graphic Container */}
                <div
                  className={`aspect-[1.58/1] w-full rounded-xl p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden transition-all duration-300 ${themeStyle.container}`}
                >
                  <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-transparent pointer-events-none"></div>

                  {/* Card Header */}
                  <div className="relative z-10 flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px] sm:text-[20px]">
                          local_dining
                        </span>
                        <span className="font-garamond text-xs sm:text-sm tracking-tight font-bold">
                          RISTORI DE L&apos;ALMA
                        </span>
                      </div>
                      <p className="text-[9px] uppercase tracking-widest opacity-80 mt-0.5">
                        PREST GASTRONOMY PASS
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-bold tracking-wider uppercase backdrop-blur-xs ${themeStyle.badge}`}
                    >
                      Stored-Value Pass
                    </span>
                  </div>

                  {/* Card Centerpiece */}
                  <div className="relative z-10 my-auto py-2">
                    <h3
                      className={`font-garamond text-xl sm:text-2xl font-bold tracking-tight leading-tight truncate ${themeStyle.title}`}
                    >
                      {giftCardName || "Untitled Gift Card"}
                    </h3>
                    <p className={`font-garamond italic text-xs sm:text-sm mt-0.5 line-clamp-1 ${themeStyle.subtitle}`}>
                      {description || "A Special Dining Experience"}
                    </p>
                    <p className="text-sm sm:text-base font-bold mt-1.5 font-mono">
                      {formatINR(denomination)}{" "}
                      <span className="text-[10px] font-normal uppercase opacity-75">Dining Value</span>
                    </p>
                  </div>

                  {/* Card Footer */}
                  <div className="relative z-10 pt-2 flex items-end justify-between border-t border-current/10">
                    <div>
                      <p className="text-[9px] uppercase tracking-widest opacity-80 font-bold">
                        Voucher ID Format
                      </p>
                      <p className="font-mono text-[11px] font-semibold tracking-wider mt-0.5">
                        RA-••••-8942-VAL
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="text-right">
                        <p className="text-[9px] uppercase tracking-widest opacity-80 font-bold">
                          Tier / Status
                        </p>
                        <p className="text-[11px] font-bold">{themeStyle.tag}</p>
                      </div>
                      <div
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shadow-xs ${themeStyle.qrBg}`}
                      >
                        <span className="material-symbols-outlined text-[16px]">qr_code_2</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Micro Explanatory Caption */}
                <div className="mt-4 p-3 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-[#5e5e5e] text-[18px] shrink-0 mt-0.5">
                    palette
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-[#0c0a09]">Dynamic Visual Sync</p>
                    <p className="text-[11px] text-[#5e5e5e] mt-0.5 leading-relaxed">
                      Live preview updates dynamically with your chosen name, description, and visual theme.
                    </p>
                  </div>
                </div>

                {/* Quick Metrics Bar */}
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-xl bg-[#f5f3ef] border border-[#e7e5e4]">
                    <span className="text-[10px] text-[#5e5e5e] uppercase tracking-wider block font-semibold">
                      Audience
                    </span>
                    <span className="text-xs font-bold text-[#0c0a09]">
                      {purchaserEligibility === "everyone" ? "Public (Everyone)" : "VIP / Selected"}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#f5f3ef] border border-[#e7e5e4]">
                    <span className="text-[10px] text-[#5e5e5e] uppercase tracking-wider block font-semibold">
                      Fulfillment
                    </span>
                    <span className="text-xs font-bold text-[#0c0a09]">Multi-Channel Pass</span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>

        {/* Bottom Sticky Action Bar */}
        <aside
          aria-label="Wizard actions"
          className="sticky bottom-0 z-40 bg-white/95 backdrop-blur-md py-3.5 px-4 sm:px-6 md:px-8 border-t border-[#e7e5e4] shadow-lg mt-auto -mx-4 sm:-mx-6 md:-mx-8 -mb-5 sm:-mb-6"
        >
          <div className="w-full flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 max-w-[1920px] mx-auto">
            {/* Left Secondary Actions */}
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <button
                type="button"
                onClick={() => {
                  if (currentStep > 1) handlePrevStep();
                  else router.push("/vouchers-gift-cards");
                }}
                className="px-3.5 py-2 rounded-xl bg-[#faf8f5] hover:bg-[#f1edec] text-[#0c0a09] text-xs font-medium border border-[#e7e5e4] transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">
                  {currentStep > 1 ? "arrow_back" : "close"}
                </span>
                <span>{currentStep > 1 ? "Back" : "Cancel"}</span>
              </button>
              <button
                type="button"
                onClick={handleSaveDraft}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#faf8f5] text-[#0c0a09] text-xs font-medium border border-[#e7e5e4] transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">bookmark_border</span>
                <span>Save as Draft</span>
              </button>
            </div>

            {/* Right Step Progression */}
            <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap sm:flex-nowrap">
              {currentStep === 4 ? (
                <>
                  <button
                    type="button"
                    onClick={handleScheduleOffer}
                    className="px-4 py-2.5 rounded-xl bg-[#faf8f5] hover:bg-[#f1edec] text-[#0c0a09] text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 border border-[#e7e5e4] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">schedule</span>
                    <span>Schedule Offer</span>
                  </button>
                  <button
                    id="btn-publish-now"
                    type="button"
                    onClick={() => setIsPublishModalOpen(true)}
                    className="px-5 sm:px-6 py-2.5 rounded-xl bg-[#0c0a09] hover:bg-[#262626] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 shadow-xs cursor-pointer border border-[#0c0a09] group"
                  >
                    <span className="material-symbols-outlined text-[18px] text-amber-300">
                      rocket_launch
                    </span>
                    <span>Publish Now</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#5e5e5e]">
                    <span>
                      {currentStep === 1 ? (
                        <>
                          Next: <strong>Step 2 — Gift Card Value</strong>
                        </>
                      ) : currentStep === 2 ? (
                        <>
                          Next: <strong>Step 3 — Dates &amp; Limits</strong>
                        </>
                      ) : (
                        <>
                          Next: <strong>Step 4 — Review &amp; Publish</strong>
                        </>
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleNextStep}
                    className="px-5 sm:px-6 py-2.5 rounded-xl bg-[#0c0a09] hover:bg-[#262626] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 shadow-xs cursor-pointer border border-[#0c0a09] group"
                  >
                    <span>
                      {currentStep === 1
                        ? "Continue to Gift Card Value"
                        : currentStep === 2
                        ? "Continue to Dates & Limits"
                        : "Continue to Review & Publish"}
                    </span>
                    <span className="material-symbols-outlined text-[18px] group-hover:translate-x-0.5 transition-transform">
                      arrow_forward
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>
        </aside>

        {/* Client-side Interactive Modal Simulation */}
        {isPublishModalOpen && (
          <div
            id="publish-modal"
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in"
          >
            <div className="bg-white max-w-md w-full rounded-2xl p-6 shadow-2xl space-y-5 border border-[#e7e5e4]">
              <div className="w-12 h-12 rounded-full bg-[#f5f3ef] flex items-center justify-center text-[#0c0a09]">
                <span className="material-symbols-outlined text-[28px]">verified</span>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-garamond text-xl font-bold text-[#0c0a09]">
                  Publish {giftCardName}?
                </h3>
                <p className="text-xs sm:text-sm text-[#5e5e5e] leading-relaxed">
                  This will issue the gift card to 3 participating branches and make it purchase-ready starting{" "}
                  <strong>{scheduleType === "immediate" ? "immediately" : startDate}</strong>. A permanent audit log entry will be created.
                </p>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  id="btn-cancel-modal"
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsPublishModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#faf8f5] hover:bg-[#f1edec] text-[#0c0a09] text-xs sm:text-sm font-medium border border-[#e7e5e4] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="btn-confirm-modal"
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleConfirmPublish}
                  className="px-4 sm:px-5 py-2 rounded-xl bg-[#0c0a09] text-white text-xs sm:text-sm font-semibold hover:bg-[#262626] transition-colors flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  {isSubmitting ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-[18px]">
                        progress_activity
                      </span>
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[18px]">check</span>
                      <span>Confirm &amp; Go to Dashboard</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PosShell>
  );
}
