"use client";

import { useState, useEffect, useMemo, useRef, ChangeEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { uploadAssetToR2 } from "../../lib/r2Upload";
import { PosShell } from "../PosShell";
import { Toast, type ToastMessage } from "../Toast";
import { getPhoneCodeForCountry } from "../../../lib/constants/countries";

type VisualTheme = "classic" | "premium" | "celebration";
type PurchaserEligibility = "everyone" | "selected";
type GiftingMode = "myself" | "someone" | "both";
type OfferCategory = "promotional" | "seasonal" | "gift" | "loyalty" | "event" | "general";

interface PrestPreset {
  id: string;
  name: string;
  subtitle: string;
  theme: VisualTheme;
  imageUrl: string;
}

function buildSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const PREST_ARTWORK_PRESETS: PrestPreset[] = [
  {
    id: "prest-michelin-gold",
    name: "Michelin Gold",
    subtitle: "Charcoal & gold filigree",
    theme: "premium",
    imageUrl: buildSvgDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1c1917"/><stop offset="55%" stop-color="#292524"/><stop offset="100%" stop-color="#0c0a09"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><circle cx="520" cy="80" r="140" fill="none" stroke="#d4af37" stroke-opacity="0.28" stroke-width="1.5"/><circle cx="520" cy="80" r="105" fill="none" stroke="#d4af37" stroke-opacity="0.18" stroke-width="1"/><path d="M40 330 Q200 260 380 330 T600 310" fill="none" stroke="#d4af37" stroke-opacity="0.3" stroke-width="1.5"/></svg>`
    ),
  },
  {
    id: "prest-linen-classic",
    name: "Classic Linen",
    subtitle: "Warm ivory & espresso",
    theme: "classic",
    imageUrl: buildSvgDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#faf8f5"/><stop offset="100%" stop-color="#ebe4d8"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><rect x="24" y="24" width="592" height="352" rx="16" fill="none" stroke="#a89f91" stroke-opacity="0.45" stroke-width="1.5"/><circle cx="540" cy="310" r="90" fill="#d6cbb9" fill-opacity="0.35"/></svg>`
    ),
  },
  {
    id: "prest-sommelier-wine",
    name: "Sommelier Reserve",
    subtitle: "Burgundy & rose gold",
    theme: "celebration",
    imageUrl: buildSvgDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4a1c1a"/><stop offset="50%" stop-color="#35110f"/><stop offset="100%" stop-color="#1e0908"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><circle cx="110" cy="320" r="150" fill="#e6b8a2" fill-opacity="0.1"/><circle cx="530" cy="90" r="110" fill="none" stroke="#e6b8a2" stroke-opacity="0.28" stroke-width="1.5"/></svg>`
    ),
  },
  {
    id: "prest-botanical-sage",
    name: "Botanical Table",
    subtitle: "Deep sage & champagne",
    theme: "premium",
    imageUrl: buildSvgDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1f2d24"/><stop offset="100%" stop-color="#121a15"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><path d="M460 360 C460 220 560 150 610 60" fill="none" stroke="#c7d3bf" stroke-opacity="0.28" stroke-width="2"/><circle cx="510" cy="140" r="70" fill="#c7d3bf" fill-opacity="0.08"/></svg>`
    ),
  },
  {
    id: "prest-midnight-tasting",
    name: "Midnight Tasting",
    subtitle: "Obsidian & silver",
    theme: "premium",
    imageUrl: buildSvgDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#020617"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><polygon points="500,40 600,140 500,240 400,140" fill="none" stroke="#cbd5e1" stroke-opacity="0.22" stroke-width="1.5"/><circle cx="140" cy="300" r="120" fill="#94a3b8" fill-opacity="0.08"/></svg>`
    ),
  },
  {
    id: "prest-celebration-terracotta",
    name: "Festive Terracotta",
    subtitle: "Warm clay & saffron",
    theme: "celebration",
    imageUrl: buildSvgDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7c2d12"/><stop offset="100%" stop-color="#431407"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><circle cx="540" cy="90" r="125" fill="#fbbf24" fill-opacity="0.14"/><circle cx="100" cy="340" r="100" fill="#fdba74" fill-opacity="0.1"/></svg>`
    ),
  },
];

const ALLOWED_ARTWORK_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);
const MAX_ARTWORK_FILE_SIZE_BYTES = 5 * 1024 * 1024;

function parseDateTimeToTimestamp(dateStr: string, timeStr?: string): number | undefined {
  if (!dateStr || !dateStr.trim()) return undefined;
  const combined = timeStr ? `${dateStr.trim()} ${timeStr.trim()}` : dateStr.trim();
  const parsed = Date.parse(combined);
  if (!Number.isNaN(parsed)) return parsed;
  const dateOnly = Date.parse(dateStr.trim());
  return Number.isNaN(dateOnly) ? undefined : dateOnly;
}

function formatDateFromTimestamp(ts?: number): string {
  if (!ts) return "";
  return new Date(ts).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function CreateGiftCardWizard({
  initialStep = 1,
}: {
  initialStep?: 1 | 2 | 3 | 4;
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editOfferId = searchParams?.get("edit") || null;

  const organizations = useQuery(api.organizations.list);
  const activeOrg = organizations && organizations.length > 0 ? organizations[0] : null;

  const orgVoucherSettings = useQuery(
    api.voucherModule.getOrganizationVoucherSettings,
    activeOrg ? { explicitOrgId: activeOrg._id } : "skip"
  );

  const existingOfferData = useQuery(
    api.voucherOffers.getVoucherOffer,
    activeOrg && editOfferId
      ? { offerIdOrDocId: editOfferId, explicitOrgId: activeOrg._id }
      : "skip"
  );

  const createVoucherOffer = useMutation(api.voucherOffers.createVoucherOffer);
  const saveVoucherOfferDraft = useMutation(api.voucherOffers.saveVoucherOfferDraft);
  const updateVoucherOffer = useMutation(api.voucherOffers.updateVoucherOffer);
  const publishVoucherOffer = useMutation(api.voucherOffers.publishVoucherOffer);
  const scheduleVoucherOffer = useMutation(api.voucherOffers.scheduleVoucherOffer);

  const createAssetUpload = useAction(api.r2.createAssetUpload);
  const confirmAssetUpload = useAction(api.r2.confirmAssetUpload);
  const getAssetDownloadUrl = useAction(api.r2.getAssetDownloadUrl);

  // Wizard Step State (1 to 4)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(initialStep);

  // Section 01 Form State
  const [giftCardName, setGiftCardName] = useState("Royal Dining Gift Card");
  const [description, setDescription] = useState(
    "Give your loved ones a special dining experience at our restaurant."
  );
  const [category, setCategory] = useState<OfferCategory>("gift");
  const [theme, setTheme] = useState<VisualTheme>("classic");
  const [voucherImageUrl, setVoucherImageUrl] = useState<string>("");
  const [voucherImageAssetId, setVoucherImageAssetId] = useState<Id<"organization_assets"> | undefined>(
    undefined
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [showPresetLibrary, setShowPresetLibrary] = useState<boolean>(true);
  const [isUploadingArtwork, setIsUploadingArtwork] = useState<boolean>(false);
  const [artworkUploadError, setArtworkUploadError] = useState<string | null>(null);
  const artworkFileInputRef = useRef<HTMLInputElement>(null);
  const [isFullPreviewOpen, setIsFullPreviewOpen] = useState<boolean>(false);

  // Section 02 Form State
  const [purchaserEligibility, setPurchaserEligibility] =
    useState<PurchaserEligibility>("everyone");

  // Section 03 Form State (Gifting is Coming Soon — default and lock to self-purchase)
  const [giftingMode, setGiftingMode] = useState<GiftingMode>("myself");

  // Step 2: Value & Pricing Engine State
  const [customerPays, setCustomerPays] = useState<number>(4500);
  const [denomination, setDenomination] = useState<number>(5000);
  const [minBill, setMinBill] = useState<number>(0);
  const [maxCap, setMaxCap] = useState<number>(0);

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

  const [redemptionConfig, setRedemptionConfig] = useState({
    partialRedemption: true,
    multipleRedemptions: true,
    multipleVouchersPerOrder: false,
    allowWithOtherPromotions: false,
    allowWithCoupons: false,
    entireStoreEligible: true,
    applicableBranches: [] as string[],
    applicableSalesChannels: ["DineIn", "TakeAway", "Delivery", "QROrdering"],
  });

  // Step 3: Guest Messaging Notifications State
  const [notifyPurchase, setNotifyPurchase] = useState(true);
  const [notifyRecipient, setNotifyRecipient] = useState(true);
  const [notifyRedemption, setNotifyRedemption] = useState(true);
  const [notifyBalance, setNotifyBalance] = useState(true);
  const [notifyExpiry, setNotifyExpiry] = useState(true);

  // Hydration tracking
  const [activeDraftOfferId, setActiveDraftOfferId] = useState<string | null>(editOfferId);
  const [hydratedOfferId, setHydratedOfferId] = useState<string | null>(null);
  const [settingsApplied, setSettingsApplied] = useState(false);

  useEffect(() => {
    if (editOfferId && editOfferId !== activeDraftOfferId) {
      setActiveDraftOfferId(editOfferId);
    }
  }, [editOfferId, activeDraftOfferId]);

  // UI Toast & Submission State
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);

  // Apply organization default voucher settings for new offers (never overwrite user-entered name/description)
  useEffect(() => {
    if (editOfferId || activeDraftOfferId || settingsApplied || !orgVoucherSettings) return;
    const settings: any = orgVoucherSettings;
    const prefs = settings.defaultVoucherPreferences;
    const policy = settings.policyConfig;

    setValidityOption("default");
    if (prefs?.defaultValidityDays && typeof prefs.defaultValidityDays === "number") {
      setCustomValidityDays(prefs.defaultValidityDays);
    }
    if (typeof policy?.minBillRequirementPaise === "number") {
      setMinBill(policy.minBillRequirementPaise / 100);
    }
    // Leave maxCap at 0 by default so new cards inherit the organization global limit
    // dynamically unless an explicit per-card override is entered.
    setRedemptionConfig((prev) => ({
      ...prev,
      partialRedemption:
        policy?.allowPartialRedemption ??
        settings.enabledFunctionality?.partialRedemption ??
        prev.partialRedemption,
      multipleVouchersPerOrder:
        policy?.allowMultipleVouchers ??
        settings.enabledFunctionality?.multiVoucherPerOrder ??
        prev.multipleVouchersPerOrder,
    }));
    setSettingsApplied(true);
  }, [editOfferId, activeDraftOfferId, settingsApplied, orgVoucherSettings]);

  // Hydrate form state when editing an existing offer
  useEffect(() => {
    const offer = existingOfferData?.offer;
    if (!offer || hydratedOfferId === offer.offerId) return;

    setGiftCardName(offer.customerDisplayName || offer.internalName || "");
    setDescription(offer.customerDescription || offer.internalDescription || "");
    if (offer.category) {
      setCategory(offer.category as OfferCategory);
    }
    if (offer.visualTheme === "classic" || offer.visualTheme === "premium" || offer.visualTheme === "celebration") {
      setTheme(offer.visualTheme);
    }
    if (offer.artworkPresetId) {
      setSelectedPresetId(offer.artworkPresetId);
    }
    if (offer.voucherImageUrl) {
      setVoucherImageUrl(offer.voucherImageUrl);
      const matchedPreset = PREST_ARTWORK_PRESETS.find(
        (preset) => preset.id === offer.artworkPresetId || preset.imageUrl === offer.voucherImageUrl
      );
      if (matchedPreset) {
        setSelectedPresetId(matchedPreset.id);
        if (!offer.visualTheme) {
          setTheme(matchedPreset.theme);
        }
      } else if (!offer.artworkPresetId) {
        setSelectedPresetId(null);
      }
    }
    if (offer.voucherImageAssetId) {
      setVoucherImageAssetId(offer.voucherImageAssetId);
    }
    setCustomerPays((offer.purchasePrice || 0) / 100);
    setDenomination((offer.totalVoucherValue || 0) / 100);

    if (offer.redemptionConfig) {
      setMinBill((offer.redemptionConfig.minimumOrderValue || 0) / 100);
      setMaxCap((offer.redemptionConfig.maximumRedemptionAmountPerOrder || 0) / 100);
      setRedemptionConfig({
        partialRedemption: offer.redemptionConfig.partialRedemption ?? true,
        multipleRedemptions: offer.redemptionConfig.multipleRedemptions ?? true,
        multipleVouchersPerOrder: offer.redemptionConfig.multipleVouchersPerOrder ?? false,
        allowWithOtherPromotions: offer.redemptionConfig.allowWithOtherPromotions ?? false,
        allowWithCoupons: offer.redemptionConfig.allowWithCoupons ?? false,
        entireStoreEligible: offer.redemptionConfig.entireStoreEligible ?? true,
        applicableBranches: offer.redemptionConfig.applicableBranches || [],
        applicableSalesChannels:
          offer.redemptionConfig.applicableSalesChannels?.length
            ? offer.redemptionConfig.applicableSalesChannels
            : ["DineIn", "TakeAway", "Delivery", "QROrdering"],
      });
    }

    if (offer.validityConfig) {
      const vc = offer.validityConfig;
      // "Selected Customers Only" is Coming Soon — always force "everyone"
      setPurchaserEligibility("everyone");
      if (vc.offerStartDate) {
        setScheduleType(vc.offerStartDate > Date.now() ? "later" : "immediate");
        setStartDate(formatDateFromTimestamp(vc.offerStartDate));
      }
      if (vc.offerStartTime) setStartTime(vc.offerStartTime);
      if (vc.offerEndDate) setEndDate(formatDateFromTimestamp(vc.offerEndDate));
      if (vc.offerEndTime) setEndTime(vc.offerEndTime);

      if (vc.validityType === "no_expiry") {
        setValidityOption("never");
      } else if (vc.validityDurationDays === 365) {
        setValidityOption("12");
      } else if (vc.validityDurationDays === 730) {
        setValidityOption("24");
      } else if (vc.validityDurationDays) {
        setValidityOption("custom");
        setCustomValidityDays(vc.validityDurationDays);
      }

      if (vc.totalIssueLimit) {
        setQuantityType("limited");
        setTotalQuantity(vc.totalIssueLimit);
      } else {
        setQuantityType("unlimited");
      }

      if (vc.maxPurchasesPerCustomer === 1) {
        setPurchaseCapType("one");
      } else if (vc.maxPurchasesPerCustomer) {
        setPurchaseCapType("max");
        setMaxPerCustomer(vc.maxPurchasesPerCustomer);
      } else {
        setPurchaseCapType("unlimited");
      }
    }

    if (offer.giftingConfig) {
      // Gifting is Coming Soon — keep UI locked to self-purchase
      setGiftingMode("myself");
    }

    setHydratedOfferId(offer.offerId);
  }, [existingOfferData, hydratedOfferId]);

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

  const handleArtworkFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_ARTWORK_MIME_TYPES.has(file.type)) {
      const errMsg = "Unsupported image format. Please upload PNG, JPG, WebP, GIF, or SVG.";
      setArtworkUploadError(errMsg);
      setToast({ message: errMsg, type: "error" });
      return;
    }

    if (file.size > MAX_ARTWORK_FILE_SIZE_BYTES) {
      const errMsg = "Image file size exceeds the 5MB limit.";
      setArtworkUploadError(errMsg);
      setToast({ message: errMsg, type: "error" });
      return;
    }

    if (!activeOrg?._id) {
      const errMsg = "No active organization selected for upload.";
      setArtworkUploadError(errMsg);
      setToast({ message: errMsg, type: "error" });
      return;
    }

    setIsUploadingArtwork(true);
    setArtworkUploadError(null);

    try {
      const uploaded = await uploadAssetToR2({
        file,
        assetType: "general",
        createAssetUploadAction: createAssetUpload,
        confirmAssetUploadAction: confirmAssetUpload,
        organizationId: String(activeOrg._id),
      });

      let resolvedUrl = "";
      try {
        const downloadRes = await getAssetDownloadUrl({ assetId: uploaded.assetId });
        resolvedUrl = downloadRes?.downloadUrl || "";
      } catch {
        resolvedUrl = URL.createObjectURL(file);
      }

      if (!resolvedUrl) {
        resolvedUrl = URL.createObjectURL(file);
      }

      setVoucherImageUrl(resolvedUrl);
      setVoucherImageAssetId(uploaded.assetId);
      setSelectedPresetId(null);
      setToast({
        message: "Gift card artwork uploaded to cloud storage.",
        type: "success",
      });
    } catch (err: any) {
      const errMsg = err?.message || "Failed to upload gift card artwork.";
      setArtworkUploadError(errMsg);
      setToast({ message: errMsg, type: "error" });
    } finally {
      setIsUploadingArtwork(false);
    }
  };

  const handleSelectPreset = (preset: PrestPreset) => {
    setSelectedPresetId(preset.id);
    setVoucherImageUrl(preset.imageUrl);
    setVoucherImageAssetId(undefined);
    setTheme(preset.theme);
    setArtworkUploadError(null);
  };

  const getValidityDisplay = () => {
    switch (validityOption) {
      case "default": {
        const prefs = (orgVoucherSettings as any)?.defaultVoucherPreferences;
        if (prefs?.validityType === "no_expiry") {
          return "Default Org Policy (Never Expires)";
        }
        const days = prefs?.defaultValidityDays ?? 90;
        return `Default Org Policy (${days} Days from purchase)`;
      }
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
    if (currentStep === 1 && giftCardName.trim().length < 3) {
      showToast("Please enter a gift card name (at least 3 characters).", "error");
      return;
    }
    if (currentStep === 2 && (Number(customerPays) <= 0 || Number(denomination) < Number(customerPays))) {
      showToast("Spendable value must be greater than or equal to customer price.", "error");
      return;
    }
    if (currentStep === 3) {
      if (scheduleType === "later") {
        const s = parseDateTimeToTimestamp(startDate, startTime);
        const e = parseDateTimeToTimestamp(endDate, endTime);
        if (!s || (e && e <= s)) {
          showToast("End date/time must be after start date/time.", "error");
          return;
        }
      }
      if (validityOption === "custom" && Number(customValidityDays) < 1) {
        showToast("Custom validity must be at least 1 day.", "error");
        return;
      }
    }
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

  const validationChecks = useMemo(() => {
    const parsedStart = parseDateTimeToTimestamp(startDate, startTime);
    const parsedEnd = parseDateTimeToTimestamp(endDate, endTime);
    const nameValid = giftCardName.trim().length >= 3;
    const payValid = Number(customerPays) > 0;
    const valueValid = Number(denomination) > 0 && Number(denomination) >= Number(customerPays);
    const channelsValid = redemptionConfig.applicableSalesChannels.length > 0;
    const orderTypesValid = redemptionConfig.applicableSalesChannels.length > 0;
    const branchesValid =
      redemptionConfig.entireStoreEligible || redemptionConfig.applicableBranches.length > 0;
    const datesValid =
      scheduleType === "immediate" ||
      (Boolean(parsedStart) && (!parsedEnd || parsedEnd > (parsedStart || 0)));
    const validityValid =
      validityOption === "never" ||
      validityOption === "default" ||
      validityOption === "12" ||
      validityOption === "24" ||
      (validityOption === "custom" && Number(customValidityDays) > 0);

    const checks = [
      nameValid,
      payValid,
      valueValid,
      channelsValid,
      orderTypesValid,
      branchesValid,
      datesValid,
      validityValid,
    ];
    return {
      nameValid,
      payValid,
      valueValid,
      channelsValid,
      orderTypesValid,
      branchesValid,
      datesValid,
      validityValid,
      passedCount: checks.filter(Boolean).length,
      totalCount: checks.length,
      allPassed: checks.every(Boolean),
    };
  }, [
    giftCardName,
    customerPays,
    denomination,
    redemptionConfig,
    scheduleType,
    startDate,
    startTime,
    endDate,
    endTime,
    validityOption,
    customValidityDays,
  ]);

  const buildOfferPayload = () => {
    const purchasePrice = Math.round(Number(customerPays) * 100);
    const baseVoucherValue = Math.round(Number(customerPays) * 100);
    const bonusValue = Math.max(0, Math.round((Number(denomination) - Number(customerPays)) * 100));

    const parsedStart =
      scheduleType === "immediate"
        ? Date.now()
        : parseDateTimeToTimestamp(startDate, startTime) ?? Date.now();
    const parsedEnd =
      scheduleType === "immediate"
        ? undefined
        : parseDateTimeToTimestamp(endDate, endTime);

    const orgPrefs = (orgVoucherSettings as any)?.defaultVoucherPreferences;
    let validityType: "relative" | "fixed" | "no_expiry" = "relative";
    let validityDurationDays: number | undefined = undefined;

    if (validityOption === "never") {
      validityType = "no_expiry";
    } else if (validityOption === "default") {
      if (orgPrefs?.validityType === "no_expiry") {
        validityType = "no_expiry";
      } else {
        validityType = "relative";
        validityDurationDays = orgPrefs?.defaultValidityDays ?? 90;
      }
    } else if (validityOption === "12") {
      validityType = "relative";
      validityDurationDays = 365;
    } else if (validityOption === "24") {
      validityType = "relative";
      validityDurationDays = 730;
    } else {
      validityType = "relative";
      validityDurationDays = Number(customValidityDays) || 90;
    }

    const existingValidity = existingOfferData?.offer?.validityConfig;
    const effectiveValidityType = existingValidity?.validityType ?? validityType;
    const effectiveValidityDurationDays =
      existingValidity?.validityType !== undefined
        ? existingValidity.validityDurationDays
        : validityDurationDays;
    const effectiveFixedExpiryDate = existingValidity?.fixedExpiryDate;

    return {
      internalName: giftCardName.trim(),
      customerDisplayName: giftCardName.trim(),
      internalDescription: description.trim() || undefined,
      customerDescription: description.trim() || undefined,
      voucherImageUrl: voucherImageUrl.trim() || undefined,
      voucherImageAssetId,
      visualTheme: theme,
      artworkPresetId: selectedPresetId || undefined,
      category,
      purchasePrice,
      baseVoucherValue,
      bonusValue,
      currency: activeOrg?.defaultCurrency || "INR",
      redemptionConfig: {
        partialRedemption: redemptionConfig.partialRedemption,
        multipleRedemptions: redemptionConfig.multipleRedemptions,
        minimumOrderValue: minBill > 0 ? Math.round(Number(minBill) * 100) : undefined,
        maximumRedemptionAmountPerOrder: maxCap > 0 ? Math.round(Number(maxCap) * 100) : undefined,
        multipleVouchersPerOrder: redemptionConfig.multipleVouchersPerOrder,
        allowWithOtherPromotions: redemptionConfig.allowWithOtherPromotions,
        allowWithCoupons: redemptionConfig.allowWithCoupons,
        entireStoreEligible: redemptionConfig.entireStoreEligible,
        applicableBranches: redemptionConfig.applicableBranches,
        applicableSalesChannels: redemptionConfig.applicableSalesChannels,
      },
      validityConfig: {
        offerStartDate: parsedStart,
        offerEndDate: parsedEnd,
        offerStartTime: (() => {
          const m = startTime.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
          if (!m) return "00:00";
          let h = parseInt(m[1], 10);
          const min = m[2];
          const mer = (m[3] || "").toUpperCase();
          if (mer === "PM" && h < 12) h += 12;
          if (mer === "AM" && h === 12) h = 0;
          return `${String(Math.min(23, Math.max(0, h))).padStart(2, "0")}:${min}`;
        })(),
        offerEndTime: (() => {
          const m = endTime.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
          if (!m) return "23:59";
          let h = parseInt(m[1], 10);
          const min = m[2];
          const mer = (m[3] || "").toUpperCase();
          if (mer === "PM" && h < 12) h += 12;
          if (mer === "AM" && h === 12) h = 0;
          return `${String(Math.min(23, Math.max(0, h))).padStart(2, "0")}:${min}`;
        })(),
        validityType: effectiveValidityType,
        validityDurationDays: effectiveValidityDurationDays,
        fixedExpiryDate: effectiveFixedExpiryDate,
        totalIssueLimit: quantityType === "limited" ? Number(totalQuantity) : undefined,
        maxPurchasesPerCustomer:
          purchaseCapType === "one"
            ? 1
            : purchaseCapType === "max"
            ? Number(maxPerCustomer)
            : undefined,
        customerEligibility: "all",
      },
      giftingConfig: {
        selfPurchaseEnabled: giftingMode === "myself" || giftingMode === "both",
        giftingEnabled: giftingMode === "someone" || giftingMode === "both",
        bothEnabled: giftingMode === "both",
      },
    };
  };

  const handlePublish = () => {
    setIsPublishModalOpen(true);
  };

  const handleConfirmPublish = async () => {
    setIsSubmitting(true);
    try {
      const payload = buildOfferPayload();
      let targetOfferId = activeDraftOfferId || editOfferId;
      if (targetOfferId) {
        await updateVoucherOffer({
          offerIdOrDocId: targetOfferId,
          ...payload,
          explicitOrgId: activeOrg?._id,
        });
        if (!existingOfferData?.offer || existingOfferData.offer.status === "draft") {
          await publishVoucherOffer({
            offerIdOrDocId: targetOfferId,
            explicitOrgId: activeOrg?._id,
          });
        }
      } else {
        const created = await createVoucherOffer({
          ...payload,
          explicitOrgId: activeOrg?._id,
        });
        targetOfferId = created.offerId;
        await publishVoucherOffer({
          offerIdOrDocId: targetOfferId,
          explicitOrgId: activeOrg?._id,
        });
      }
      setIsPublishModalOpen(false);
      showToast("Gift card offer published successfully! Redirecting to Gift Card Management Dashboard...");
      setTimeout(() => {
        router.push("/vouchers-gift-cards");
      }, 800);
    } catch (err: any) {
      showToast(err?.message || "Failed to publish gift card offer", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleScheduleOffer = async () => {
    setIsSubmitting(true);
    try {
      const payload = buildOfferPayload();
      let targetOfferId = activeDraftOfferId || editOfferId;
      if (targetOfferId) {
        await updateVoucherOffer({
          offerIdOrDocId: targetOfferId,
          ...payload,
          explicitOrgId: activeOrg?._id,
        });
      } else {
        const created = await createVoucherOffer({
          ...payload,
          explicitOrgId: activeOrg?._id,
        });
        targetOfferId = created.offerId;
      }
      const startTs = parseDateTimeToTimestamp(startDate, startTime);
      const futureStart = startTs && startTs > Date.now() ? startTs : Date.now() + 86400000;
      await scheduleVoucherOffer({
        offerIdOrDocId: targetOfferId,
        offerStartDate: futureStart,
        explicitOrgId: activeOrg?._id,
      });
      showToast("Gift card offer scheduled successfully!");
      setTimeout(() => {
        router.push("/vouchers-gift-cards");
      }, 800);
    } catch (err: any) {
      showToast(err?.message || "Failed to schedule gift card offer", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveDraft = async () => {
    setIsSubmitting(true);
    try {
      const payload = buildOfferPayload();
      const targetId = activeDraftOfferId || editOfferId;
      if (targetId) {
        if (!existingOfferData?.offer || existingOfferData.offer.status === "draft") {
          await saveVoucherOfferDraft({
            offerIdOrDocId: targetId,
            ...payload,
            explicitOrgId: activeOrg?._id,
          });
        } else {
          await updateVoucherOffer({
            offerIdOrDocId: targetId,
            ...payload,
            explicitOrgId: activeOrg?._id,
          });
        }
      } else {
        const created = await createVoucherOffer({
          ...payload,
          explicitOrgId: activeOrg?._id,
        });
        setActiveDraftOfferId(created.offerId);
        setHydratedOfferId(created.offerId);
        router.replace(`/vouchers-gift-cards/create?edit=${encodeURIComponent(created.offerId)}`);
      }
      showToast("Draft saved successfully!");
    } catch (err: any) {
      showToast(err?.message || "Failed to save draft", "error");
    } finally {
      setIsSubmitting(false);
    }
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

  const renderCanonicalGiftCardPreview = (compact = false) => (
    <div
      className={`${compact ? "min-h-[185px] p-4" : "min-h-[220px] p-5 sm:p-6"} w-full rounded-xl flex flex-col justify-between gap-4 relative transition-all duration-300 ${themeStyle.container}`}
    >
      {voucherImageUrl && (
        <div
          className="absolute inset-0 rounded-xl bg-cover bg-center opacity-30 pointer-events-none"
          style={{ backgroundImage: `url("${voucherImageUrl}")` }}
        />
      )}
      <div className="absolute inset-0 rounded-xl bg-gradient-to-tr from-transparent via-white/20 to-transparent pointer-events-none"></div>

      {/* Card Header */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] sm:text-[20px]">
              local_dining
            </span>
            <span className="font-garamond text-xs sm:text-sm tracking-tight font-bold truncate">
              {activeOrg?.name ? activeOrg.name.toUpperCase() : "STORE"}
            </span>
          </div>
          <p className="text-[9px] uppercase tracking-widest opacity-80 mt-0.5">
            PREST GASTRONOMY PASS
          </p>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[9px] font-bold tracking-wider uppercase backdrop-blur-xs shrink-0 ${themeStyle.badge}`}
        >
          {extraValue > 0 ? `+${formatINR(extraValue)} Bonus` : "Stored-Value Pass"}
        </span>
      </div>

      {/* Card Centerpiece */}
      <div className="relative z-10 my-auto py-1.5">
        <h3
          className={`font-garamond ${compact ? "text-lg sm:text-xl" : "text-xl sm:text-2xl"} font-bold tracking-tight leading-tight truncate ${themeStyle.title}`}
        >
          {giftCardName || "Untitled Gift Card"}
        </h3>
        <p className={`font-garamond italic text-xs sm:text-sm mt-0.5 line-clamp-1 ${themeStyle.subtitle}`}>
          {description || "A Special Dining Experience"}
        </p>
        <p className="text-sm sm:text-base font-bold mt-1.5 font-mono">
          {formatINR(denomination)}{" "}
          <span className="text-[10px] font-normal uppercase opacity-75">
            Dining Value{customerPays > 0 ? ` • Pay ${formatINR(customerPays)}` : ""}
          </span>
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
  );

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
                  {existingOfferData?.offer?.offerId
                    ? `Offer ID: ${existingOfferData.offer.offerId}`
                    : "Draft ID: GC-88219-V5"}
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
                      : activeOrg?.name
                      ? `${activeOrg.name} Vault`
                      : "Store Vault"}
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
                <span className="material-symbols-outlined text-[18px] text-[#0c0a09]">
                  {validationChecks.allPassed ? "check_circle" : "info"}
                </span>
                <span className="text-xs font-semibold">
                  {validationChecks.allPassed
                    ? `All ${validationChecks.totalCount} validation checks passed`
                    : `${validationChecks.passedCount} of ${validationChecks.totalCount} validation checks passed`}
                </span>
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
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs sm:text-sm text-[#0c0a09] font-semibold">
                        Gift Card Artwork
                      </label>
                      {voucherImageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setVoucherImageUrl("");
                            setVoucherImageAssetId(undefined);
                            setSelectedPresetId(null);
                            setArtworkUploadError(null);
                          }}
                          className="text-[11px] font-medium text-[#5e5e5e] hover:text-[#0c0a09] underline cursor-pointer"
                        >
                          Clear Artwork
                        </button>
                      )}
                    </div>

                    <input
                      ref={artworkFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                      onChange={handleArtworkFileChange}
                      className="hidden"
                      aria-label="Upload gift card artwork image"
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Dropzone Card */}
                      <button
                        type="button"
                        disabled={isUploadingArtwork}
                        onClick={() => artworkFileInputRef.current?.click()}
                        className="p-4 rounded-xl bg-[#faf8f5] border border-dashed border-[#e7e5e4] flex flex-col items-center justify-center text-center group cursor-pointer hover:bg-[#f5f3ef] transition-all disabled:opacity-60 disabled:cursor-wait"
                      >
                        <div className="w-10 h-10 rounded-full bg-white border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] mb-2 group-hover:scale-105 transition-transform shadow-xs">
                          <span className="material-symbols-outlined text-[20px]">
                            {isUploadingArtwork ? "hourglass_top" : "cloud_upload"}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#0c0a09]">
                          {isUploadingArtwork ? "Uploading to Cloud Storage..." : "Upload custom image"}
                        </p>
                        <p className="text-[10px] text-[#5e5e5e] mt-0.5">
                          PNG, JPG, WebP, GIF or SVG up to 5MB (16:9 ratio)
                        </p>
                        {voucherImageUrl && !selectedPresetId && (
                          <span className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                            <span className="material-symbols-outlined text-[12px]">check_circle</span>
                            Custom Artwork Active
                          </span>
                        )}
                      </button>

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
                              {PREST_ARTWORK_PRESETS.length} Assets
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5e5e5e] mt-2 leading-relaxed">
                            Access our house library of Michelin-inspired imagery and culinary engravings.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowPresetLibrary((prev) => !prev)}
                          className="mt-3 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-white text-[#0c0a09] text-xs font-medium hover:bg-[#faf8f5] transition-colors shadow-xs border border-[#e7e5e4] cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">photo_library</span>
                          {showPresetLibrary ? "Hide Preset Library" : "Browse Preset Library"}
                        </button>
                      </div>
                    </div>

                    {artworkUploadError && (
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                        {artworkUploadError}
                      </p>
                    )}

                    {/* Curated PREST Presets Grid */}
                    {showPresetLibrary && (
                      <div
                        data-testid="prest-preset-grid"
                        className="p-3.5 rounded-xl bg-[#faf8f5] border border-[#e7e5e4] space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-[#0c0a09]">
                            Select a Curated PREST Preset
                          </span>
                          <span className="text-[10px] text-[#5e5e5e]">
                            Updates Live Preview immediately
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {PREST_ARTWORK_PRESETS.map((preset) => {
                            const isSelected =
                              selectedPresetId === preset.id ||
                              voucherImageUrl === preset.imageUrl;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => handleSelectPreset(preset)}
                                className={`group text-left rounded-xl p-2 border transition-all cursor-pointer ${
                                  isSelected
                                    ? "bg-white border-[#0c0a09] ring-2 ring-[#0c0a09]/15 shadow-xs"
                                    : "bg-white/80 border-[#e7e5e4] hover:border-[#0c0a09]/50"
                                }`}
                              >
                                <div className="aspect-[16/10] w-full rounded-lg overflow-hidden border border-[#e7e5e4] mb-1.5 relative">
                                  <img
                                    src={preset.imageUrl}
                                    alt={preset.name}
                                    className="w-full h-full object-cover"
                                  />
                                  {isSelected && (
                                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#0c0a09] text-white flex items-center justify-center">
                                      <span className="material-symbols-outlined text-[11px]">check</span>
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] font-bold text-[#0c0a09] truncate">
                                  {preset.name}
                                </p>
                                <p className="text-[10px] text-[#5e5e5e] truncate">
                                  {preset.subtitle}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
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
                              {activeOrg?.name || "Store"}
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

                    {/* Option 2: Selected Customers (Coming Soon) */}
                    <label
                      aria-disabled="true"
                      className="flex items-start gap-3.5 p-3.5 sm:p-4 rounded-xl border bg-[#faf8f5] border-[#e7e5e4] opacity-60 cursor-not-allowed select-none"
                    >
                      <input
                        type="radio"
                        name="purchaser-eligibility"
                        value="selected"
                        checked={false}
                        disabled
                        readOnly
                        className="mt-1 accent-[#0c0a09] w-4 h-4 cursor-not-allowed"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <p className="text-xs sm:text-sm font-semibold text-[#0c0a09]">
                            Selected Customers Only
                          </p>
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold uppercase tracking-wider">
                            Coming Soon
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
                      aria-disabled="true"
                      className="p-3 rounded-xl border flex items-center gap-3 bg-[#f5f3ef]/70 border-[#e7e5e4] opacity-60 cursor-not-allowed select-none"
                    >
                      <input
                        type="radio"
                        name="gifting-mode"
                        value="someone"
                        checked={false}
                        disabled
                        onChange={() => {}}
                        className="accent-[#0c0a09] cursor-not-allowed"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="text-xs font-semibold text-[#0c0a09]">Gift to Someone Else</p>
                          <span className="text-[9px] font-bold uppercase tracking-wider bg-[#eae8e4] text-[#5e5e5e] px-1.5 py-0.5 rounded shrink-0">
                            Coming Soon
                          </span>
                        </div>
                        <p className="text-[10px] text-[#5e5e5e]">Recipient only</p>
                      </div>
                    </label>

                    <label
                      aria-disabled="true"
                      className="p-3 rounded-xl border flex items-center gap-3 bg-[#f5f3ef]/70 border-[#e7e5e4] opacity-60 cursor-not-allowed select-none"
                    >
                      <input
                        type="radio"
                        name="gifting-mode"
                        value="both"
                        checked={false}
                        disabled
                        onChange={() => {}}
                        className="accent-[#0c0a09] cursor-not-allowed"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="text-xs font-bold text-[#0c0a09]">Allow Both</p>
                          <span className="text-[9px] font-bold uppercase tracking-wider bg-[#eae8e4] text-[#5e5e5e] px-1.5 py-0.5 rounded shrink-0">
                            Coming Soon
                          </span>
                        </div>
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
                          <span className="font-semibold text-[#0c0a09] font-mono">{getPhoneCodeForCountry(activeOrg?.country)}</span>
                          <span>00000 00000</span>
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

                {/* SECTION 04 — ORDER REDEMPTION LIMITS */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#5e5e5e]">
                        04 • Order Redemption Limits
                      </span>
                      <h3 className="font-garamond text-lg font-bold text-[#0c0a09] mt-0.5">
                        Minimum Bill &amp; Per-Order Deduction Cap
                      </h3>
                      <p className="text-xs text-[#5e5e5e] mt-0.5">
                        Leave at 0 to inherit your organization&apos;s global voucher policy limit.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="gc-min-bill" className="block text-xs font-semibold text-[#0c0a09] mb-1.5">
                        Minimum Order Bill ({activeOrg?.defaultCurrencySymbol || "₹"})
                      </label>
                      <input
                        id="gc-min-bill"
                        type="number"
                        min={0}
                        value={minBill}
                        onChange={(e) => setMinBill(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#e7e5e4] bg-[#faf8f5] text-sm font-semibold text-[#0c0a09] focus:outline-none focus:ring-2 focus:ring-[#0c0a09]/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="gc-max-cap" className="block text-xs font-semibold text-[#0c0a09] mb-1.5">
                        Max Redemption Per Order ({activeOrg?.defaultCurrencySymbol || "₹"})
                      </label>
                      <input
                        id="gc-max-cap"
                        type="number"
                        min={0}
                        value={maxCap}
                        onChange={(e) => setMaxCap(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#e7e5e4] bg-[#faf8f5] text-sm font-semibold text-[#0c0a09] focus:outline-none focus:ring-2 focus:ring-[#0c0a09]/20"
                      />
                      <p className="text-[11px] text-[#5e5e5e] mt-1">
                        {maxCap > 0
                          ? `Capped at ${formatINR(maxCap)} per order (respects global max if lower).`
                          : orgVoucherSettings?.policyConfig?.maxPerOrderUsagePaise
                            ? `Inherits organization global limit (${formatINR(orgVoucherSettings.policyConfig.maxPerOrderUsagePaise / 100)}/order).`
                            : "No per-order cap configured."}
                      </p>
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

                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                        How Long Will Purchased Gift Cards Remain Valid?
                      </h2>
                      <p className="text-xs text-[#5e5e5e] mt-0.5">
                        Establish the redemption period calculated from the moment of customer checkout.
                      </p>
                    </div>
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
                          Follows restaurant organization policy ({getValidityDisplay()}).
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
                            min={1}
                            value={customValidityDays}
                            onChange={(e) =>
                              setCustomValidityDays(Math.max(1, Number(e.target.value) || 1))
                            }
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
                          : "bg-white border-[#e7e5e4] hover:bg-[#faf8f5]"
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
                            min={1}
                            value={maxPerCustomer}
                            onChange={(e) => {
                              setPurchaseCapType("max");
                              setMaxPerCustomer(Math.max(1, Number(e.target.value) || 1));
                            }}
                            className="w-full pl-3.5 pr-28 py-2 bg-white text-[#0c0a09] text-xs font-medium rounded-lg border border-[#e7e5e4] focus:outline-none focus:border-[#0c0a09]"
                          />
                          <span className="absolute right-3.5 text-[#5e5e5e] text-xs pointer-events-none">
                            per customer
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5e5e5e] flex items-center gap-1.5 pt-1">
                          <span className="material-symbols-outlined text-[14px] text-emerald-600">
                            verified_user
                          </span>
                          Customers are verified and tracked via registered mobile number ({getPhoneCodeForCountry(activeOrg?.country)}).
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
                    <div className="flex items-center gap-2 mb-1">
                      <h2 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                        Automated Guest Alerts &amp; Notifications
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-200">
                        Coming Soon
                      </span>
                    </div>
                    <p className="text-xs text-[#5e5e5e] mt-0.5">
                      Configured omnichannel triggers sent instantly through connected restaurant relays.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200 flex items-center gap-3">
                    <span className="material-symbols-outlined text-[18px] text-amber-800 shrink-0">lock_clock</span>
                    <p className="text-xs text-amber-900 font-medium">
                      Coming Soon — Automated guest alerts and notification triggers are disabled while messaging relays are finalized.
                    </p>
                  </div>

                  {/* Notification Toggles Group */}
                  <div className="space-y-2 pt-1 opacity-60 pointer-events-none select-none">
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
                        disabled
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-not-allowed rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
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
                        disabled
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-not-allowed rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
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
                        disabled
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-not-allowed rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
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
                        disabled
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-not-allowed rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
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
                        disabled
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-not-allowed rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none ${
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

                {/* SECTION 04 — ORDER REDEMPTION LIMITS */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#5e5e5e]">
                        04 • Order Redemption Limits
                      </span>
                      <h3 className="font-garamond text-lg font-bold text-[#0c0a09] mt-0.5">
                        Minimum Bill &amp; Per-Order Deduction Cap
                      </h3>
                      <p className="text-xs text-[#5e5e5e] mt-0.5">
                        Leave at 0 to inherit your organization&apos;s global voucher policy limit.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="gc-min-bill" className="block text-xs font-semibold text-[#0c0a09] mb-1.5">
                        Minimum Order Bill ({activeOrg?.defaultCurrencySymbol || "₹"})
                      </label>
                      <input
                        id="gc-min-bill"
                        type="number"
                        min={0}
                        value={minBill}
                        onChange={(e) => setMinBill(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#e7e5e4] bg-[#faf8f5] text-sm font-semibold text-[#0c0a09] focus:outline-none focus:ring-2 focus:ring-[#0c0a09]/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="gc-max-cap" className="block text-xs font-semibold text-[#0c0a09] mb-1.5">
                        Max Redemption Per Order ({activeOrg?.defaultCurrencySymbol || "₹"})
                      </label>
                      <input
                        id="gc-max-cap"
                        type="number"
                        min={0}
                        value={maxCap}
                        onChange={(e) => setMaxCap(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#e7e5e4] bg-[#faf8f5] text-sm font-semibold text-[#0c0a09] focus:outline-none focus:ring-2 focus:ring-[#0c0a09]/20"
                      />
                      <p className="text-[11px] text-[#5e5e5e] mt-1">
                        {maxCap > 0
                          ? `Capped at ${formatINR(maxCap)} per order (respects global max if lower).`
                          : orgVoucherSettings?.policyConfig?.maxPerOrderUsagePaise
                            ? `Inherits organization global limit (${formatINR(orgVoucherSettings.policyConfig.maxPerOrderUsagePaise / 100)}/order).`
                            : "No per-order cap configured."}
                      </p>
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
                      {validationChecks.passedCount} / {validationChecks.totalCount} READY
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

                {/* SECTION 04 — ORDER REDEMPTION LIMITS */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#5e5e5e]">
                        04 • Order Redemption Limits
                      </span>
                      <h3 className="font-garamond text-lg font-bold text-[#0c0a09] mt-0.5">
                        Minimum Bill &amp; Per-Order Deduction Cap
                      </h3>
                      <p className="text-xs text-[#5e5e5e] mt-0.5">
                        Leave at 0 to inherit your organization&apos;s global voucher policy limit.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="gc-min-bill" className="block text-xs font-semibold text-[#0c0a09] mb-1.5">
                        Minimum Order Bill ({activeOrg?.defaultCurrencySymbol || "₹"})
                      </label>
                      <input
                        id="gc-min-bill"
                        type="number"
                        min={0}
                        value={minBill}
                        onChange={(e) => setMinBill(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#e7e5e4] bg-[#faf8f5] text-sm font-semibold text-[#0c0a09] focus:outline-none focus:ring-2 focus:ring-[#0c0a09]/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="gc-max-cap" className="block text-xs font-semibold text-[#0c0a09] mb-1.5">
                        Max Redemption Per Order ({activeOrg?.defaultCurrencySymbol || "₹"})
                      </label>
                      <input
                        id="gc-max-cap"
                        type="number"
                        min={0}
                        value={maxCap}
                        onChange={(e) => setMaxCap(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#e7e5e4] bg-[#faf8f5] text-sm font-semibold text-[#0c0a09] focus:outline-none focus:ring-2 focus:ring-[#0c0a09]/20"
                      />
                      <p className="text-[11px] text-[#5e5e5e] mt-1">
                        {maxCap > 0
                          ? `Capped at ${formatINR(maxCap)} per order (respects global max if lower).`
                          : orgVoucherSettings?.policyConfig?.maxPerOrderUsagePaise
                            ? `Inherits organization global limit (${formatINR(orgVoucherSettings.policyConfig.maxPerOrderUsagePaise / 100)}/order).`
                            : "No per-order cap configured."}
                      </p>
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
                  <div className="relative w-full min-h-[220px] rounded-2xl bg-[#0c0a09] text-white p-5 shadow-xl flex flex-col justify-between gap-4 border border-stone-800">
                    {voucherImageUrl && (
                      <div
                        className="absolute inset-0 rounded-2xl bg-cover bg-center opacity-35 pointer-events-none"
                        style={{ backgroundImage: `url("${voucherImageUrl}")` }}
                      />
                    )}
                    {/* Subtle Ambient Layers */}
                    <div className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-stone-700/20 blur-2xl pointer-events-none"></div>
                    <div className="absolute -left-8 -bottom-8 w-36 h-36 rounded-full bg-stone-800/30 blur-xl pointer-events-none"></div>

                    {/* Card Top Row */}
                    <div className="relative z-10 flex items-start justify-between">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-stone-400">
                          <span className="material-symbols-outlined text-[16px]">local_dining</span>
                          <span className="text-[9px] uppercase tracking-widest font-bold">
                            {activeOrg?.name ? `${activeOrg.name.toUpperCase()} • PREST` : "STORE • PREST"}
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
                          <span>
                            {redemptionConfig.entireStoreEligible
                              ? "All Branches"
                              : `${redemptionConfig.applicableBranches.length} Selected ${redemptionConfig.applicableBranches.length === 1 ? "Branch" : "Branches"}`}
                          </span>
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
                          Customer Dining Experience Guaranteed at {activeOrg?.name || "Our Store"}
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
                          {scheduleType === "immediate"
                            ? "Immediate"
                            : (() => {
                                const s = parseDateTimeToTimestamp(startDate, startTime);
                                const e = parseDateTimeToTimestamp(endDate, endTime);
                                if (s && e && e > s) {
                                  return `${Math.max(1, Math.round((e - s) / 86400000))} Days Active`;
                                }
                                return "Scheduled";
                              })()}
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

                  {/* Shared Gift Card Pass Preview (Step 3) */}
                  {renderCanonicalGiftCardPreview(true)}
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

                {/* Shared Digital Gift Card Visualizer (Step 2) */}
                {renderCanonicalGiftCardPreview(false)}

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
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#e7e5e4] shadow-md relative transition-all duration-300">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#f1edec] mb-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse shrink-0"></span>
                    <span className="text-[10px] uppercase tracking-wider text-[#0c0a09] font-bold truncate">
                      Live Gift Card Preview • Step {currentStep} of 4
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsFullPreviewOpen(true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#faf8f5] hover:bg-[#f1edec] border border-[#e7e5e4] text-[10px] font-semibold text-[#0c0a09] shrink-0 cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[13px]">open_in_full</span>
                    Full Preview
                  </button>
                </div>

                {/* Shared Card Graphic Container (Steps 1 & 4) */}
                {renderCanonicalGiftCardPreview(false)}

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

                {/* SECTION 04 — ORDER REDEMPTION LIMITS */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#e7e5e4] shadow-xs space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#5e5e5e]">
                        04 • Order Redemption Limits
                      </span>
                      <h3 className="font-garamond text-lg font-bold text-[#0c0a09] mt-0.5">
                        Minimum Bill &amp; Per-Order Deduction Cap
                      </h3>
                      <p className="text-xs text-[#5e5e5e] mt-0.5">
                        Leave at 0 to inherit your organization&apos;s global voucher policy limit.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="gc-min-bill" className="block text-xs font-semibold text-[#0c0a09] mb-1.5">
                        Minimum Order Bill ({activeOrg?.defaultCurrencySymbol || "₹"})
                      </label>
                      <input
                        id="gc-min-bill"
                        type="number"
                        min={0}
                        value={minBill}
                        onChange={(e) => setMinBill(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#e7e5e4] bg-[#faf8f5] text-sm font-semibold text-[#0c0a09] focus:outline-none focus:ring-2 focus:ring-[#0c0a09]/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="gc-max-cap" className="block text-xs font-semibold text-[#0c0a09] mb-1.5">
                        Max Redemption Per Order ({activeOrg?.defaultCurrencySymbol || "₹"})
                      </label>
                      <input
                        id="gc-max-cap"
                        type="number"
                        min={0}
                        value={maxCap}
                        onChange={(e) => setMaxCap(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#e7e5e4] bg-[#faf8f5] text-sm font-semibold text-[#0c0a09] focus:outline-none focus:ring-2 focus:ring-[#0c0a09]/20"
                      />
                      <p className="text-[11px] text-[#5e5e5e] mt-1">
                        {maxCap > 0
                          ? `Capped at ${formatINR(maxCap)} per order (respects global max if lower).`
                          : orgVoucherSettings?.policyConfig?.maxPerOrderUsagePaise
                            ? `Inherits organization global limit (${formatINR(orgVoucherSettings.policyConfig.maxPerOrderUsagePaise / 100)}/order).`
                            : "No per-order cap configured."}
                      </p>
                    </div>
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

        {/* Full Preview Modal */}
        {isFullPreviewOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Full Gift Card Preview"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          >
            <div className="bg-white rounded-2xl border border-[#e7e5e4] shadow-2xl max-w-lg w-full p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#f1edec]">
                <div>
                  <h3 className="font-garamond text-lg sm:text-xl font-bold text-[#0c0a09]">
                    Full Gift Card Preview
                  </h3>
                  <p className="text-xs text-[#5e5e5e]">
                    Complete card layout as seen by customers
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsFullPreviewOpen(false)}
                  className="w-8 h-8 rounded-lg bg-[#faf8f5] hover:bg-[#f1edec] border border-[#e7e5e4] flex items-center justify-center text-[#0c0a09] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div
                className={`min-h-[240px] w-full rounded-xl p-6 flex flex-col justify-between gap-4 relative ${themeStyle.container}`}
              >
                {voucherImageUrl && (
                  <div
                    className="absolute inset-0 rounded-xl bg-cover bg-center opacity-30 pointer-events-none"
                    style={{ backgroundImage: `url("${voucherImageUrl}")` }}
                  />
                )}
                <div className="relative z-10 flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[20px]">local_dining</span>
                      <span className="font-garamond text-sm tracking-tight font-bold">
                        {activeOrg?.name ? activeOrg.name.toUpperCase() : "STORE"}
                      </span>
                    </div>
                    <p className="text-[10px] uppercase tracking-widest opacity-80 mt-0.5">
                      PREST GASTRONOMY PASS
                    </p>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase ${themeStyle.badge}`}>
                    Stored-Value Pass
                  </span>
                </div>

                <div className="relative z-10 my-auto py-2">
                  <h3 className={`font-garamond text-2xl font-bold tracking-tight leading-tight ${themeStyle.title}`}>
                    {giftCardName || "Untitled Gift Card"}
                  </h3>
                  <p className={`font-garamond italic text-sm mt-1 ${themeStyle.subtitle}`}>
                    {description || "A Special Dining Experience"}
                  </p>
                  <p className="text-lg font-bold mt-2 font-mono">
                    {formatINR(denomination)}{" "}
                    <span className="text-[11px] font-normal uppercase opacity-75">Dining Value</span>
                  </p>
                </div>

                <div className="relative z-10 pt-3 flex items-end justify-between border-t border-current/10">
                  <div>
                    <p className="text-[9px] uppercase tracking-widest opacity-80 font-bold">
                      Voucher ID Format
                    </p>
                    <p className="font-mono text-xs font-semibold tracking-wider mt-0.5">
                      RA-••••-8942-VAL
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="text-right">
                      <p className="text-[9px] uppercase tracking-widest opacity-80 font-bold">
                        Tier / Status
                      </p>
                      <p className="text-xs font-bold">{themeStyle.tag}</p>
                    </div>
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shadow-xs ${themeStyle.qrBg}`}>
                      <span className="material-symbols-outlined text-[18px]">qr_code_2</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </PosShell>
  );
}
