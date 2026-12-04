"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  ReactNode,
  useCallback,
} from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export type BurnRewardCategory = "item_redemption" | "discount_reward";
export type BurnItemSelectionMode =
  "specific_item" | "from_category" | "multi_choice_bundle";
export type BurnVisualAssetSource = "pos_item_photo" | "custom_banner";
export type BurnDiscountMode = "percentage" | "flat";
export type BurnDiscountScope = "entire_folio" | "specific_categories";
export type BurnPassTheme = "noir" | "amber" | "emerald" | "navy";
export type BurnAudienceSegment =
  | "all"
  | "loyalty_members"
  | "first_time"
  | "returning"
  | "vip_tiers"
  | "selected_custom";
export type BurnResetCadence = "never" | "daily" | "weekly" | "monthly";
export type BurnScheduleMode = "immediate" | "scheduled";
export type BurnAvailableDaysScope = "all" | "weekdays" | "weekends" | "custom";

export interface LoyaltyBurnWizardState {
  // Identity & Wallet Pass
  title: string;
  description: string;
  badgeLabel: string;
  passTheme: BurnPassTheme;
  rewardCategory: BurnRewardCategory;

  // Item Redemption (Step 1 variant A)
  itemSelectionMode: BurnItemSelectionMode;
  selectedItemIds: string[];
  selectedCategoryNames: string[];
  bundlePickCount: number;
  visualAssetSource: BurnVisualAssetSource;
  customAssetUrl: string;

  // Discount Reward (Step 1 variant B)
  discountMode: BurnDiscountMode;
  discountValue: number | "";
  hasMaxCap: boolean;
  maxDiscountCap: number | "";
  minSpendAmount: number | "";
  discountScope: BurnDiscountScope;
  eligibleCategories: string[];

  // Step 2: Points Calibration
  pointsCost: number;
  estimatedItemCost: number | "";

  // Step 3: Tier Access & Audience
  audienceSegment: BurnAudienceSegment;
  allowedTiers: string[];
  selectedCustomerPhones: string[];

  // Step 4: Limits, Channels & Redemption Guardrails
  unlimitedClaims: boolean;
  maxTotalClaims: number | "";
  resetCadence: BurnResetCadence;
  perCustomerLimit: number | "unlimited";
  perOrderLimit: number | "unlimited";
  excludeAlcohol: boolean;
  allowStackingWithEarn: boolean;
  claimChannels: {
    qr: boolean;
    cashier: boolean;
  };
  orderTypes: {
    dine_in: boolean;
    takeaway: boolean;
    delivery: boolean;
  };
  claimValidityDays: number | "same_day";
  verificationModes: {
    qr_scan: boolean;
    manual_code: boolean;
    mobile_otp: boolean;
  };

  // Step 5: Validity & Schedule
  scheduleMode: BurnScheduleMode;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  hasEndDate: boolean;
  timezone: string;
  availableDaysScope: BurnAvailableDaysScope;
  availableDays: string[];
  shiftMode: "all_day" | "time_window";
  shiftStartTime: string;
  shiftEndTime: string;
  totalClaimsUsed: number;

  // Meta
  currentStep: number;
  isSaving: boolean;
  isActivating: boolean;
}

export const INITIAL_BURN_WIZARD_STATE: LoyaltyBurnWizardState = {
  title: "Artisan Signature Reward",
  description:
    "Redeem your loyalty points for a curated dining privilege across dine-in, takeaway, and online orders.",
  badgeLabel: "MEMBER REWARD",
  passTheme: "noir",
  rewardCategory: "item_redemption",

  itemSelectionMode: "specific_item",
  selectedItemIds: [],
  selectedCategoryNames: [],
  bundlePickCount: 2,
  visualAssetSource: "pos_item_photo",
  customAssetUrl: "",

  discountMode: "percentage",
  discountValue: 15,
  hasMaxCap: true,
  maxDiscountCap: 250,
  minSpendAmount: 500,
  discountScope: "entire_folio",
  eligibleCategories: [],

  pointsCost: 250,
  estimatedItemCost: 45,

  audienceSegment: "all",
  allowedTiers: ["Silver", "Gold", "Platinum"],
  selectedCustomerPhones: [],

  unlimitedClaims: true,
  maxTotalClaims: 500,
  resetCadence: "never",
  perCustomerLimit: "unlimited",
  perOrderLimit: 1,
  excludeAlcohol: true,
  allowStackingWithEarn: true,
  claimChannels: {
    qr: true,
    cashier: true,
  },
  orderTypes: {
    dine_in: true,
    takeaway: true,
    delivery: false,
  },
  claimValidityDays: 7,
  verificationModes: {
    qr_scan: true,
    manual_code: true,
    mobile_otp: true,
  },

  scheduleMode: "immediate",
  startDate: "2026-12-01",
  endDate: "2027-03-31",
  startTime: "09:00 AM",
  endTime: "11:00 PM",
  hasEndDate: false,
  timezone: "Asia/Kolkata",
  availableDaysScope: "all",
  availableDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  shiftMode: "all_day",
  shiftStartTime: "04:00 PM",
  shiftEndTime: "07:00 PM",
  totalClaimsUsed: 0,

  currentStep: 1,
  isSaving: false,
  isActivating: false,
};

const BURN_LOCAL_STORAGE_KEY = "prest_loyalty_burn_wizard_draft_v1";

export function clearLoyaltyBurnWizardDraftStorage() {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(BURN_LOCAL_STORAGE_KEY);
    } catch {}
  }
}

export function parseScheduleTimestamp(
  dateStr: string,
  timeStr?: string,
  fallbackEndOfDay?: boolean,
): number | undefined {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return undefined;
  }
  let hours = fallbackEndOfDay ? 23 : 0;
  let minutes = fallbackEndOfDay ? 59 : 0;

  if (timeStr) {
    const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (match) {
      hours = parseInt(match[1], 10);
      minutes = parseInt(match[2], 10);
      const meridiem = match[3]?.toUpperCase();
      if (meridiem === "PM" && hours < 12) hours += 12;
      if (meridiem === "AM" && hours === 12) hours = 0;
    }
  }

  const [y, m, d] = dateStr.split("-").map((n) => parseInt(n, 10));
  const ts = new Date(y, m - 1, d, hours, minutes, 0, 0).getTime();
  return Number.isFinite(ts) ? ts : undefined;
}

export function formatTimestampToDateInput(
  ts: number | undefined,
  fallback: string,
): string {
  if (typeof ts !== "number" || !Number.isFinite(ts)) return fallback;
  const dt = new Date(ts);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildSaveDraftBurnPayload(
  state: LoyaltyBurnWizardState,
  options?: {
    rewardId?: string | null;
    stepNumber?: number;
  },
) {
  const isDiscount = state.rewardCategory === "discount_reward";
  const targetStep = Math.min(
    6,
    Math.max(1, options?.stepNumber ?? state.currentStep),
  );
  const numericPoints = Math.max(
    1,
    Number.isFinite(Number(state.pointsCost)) ? Number(state.pointsCost) : 250,
  );
  const numericDiscountValue = Math.max(0, Number(state.discountValue) || 0);
  const numericMaxCap = Math.max(0, Number(state.maxDiscountCap) || 0);
  const numericMinSpend = Math.max(0, Number(state.minSpendAmount) || 0);
  const numericMaxClaims = Math.max(1, Number(state.maxTotalClaims) || 1);

  const scheduledStartAt =
    state.scheduleMode === "scheduled"
      ? parseScheduleTimestamp(state.startDate, state.startTime, false)
      : undefined;
  const scheduledEndAt = state.hasEndDate
    ? parseScheduleTimestamp(state.endDate, state.endTime, true)
    : undefined;

  return {
    ...(options?.rewardId && options.rewardId.length > 10
      ? { rewardId: options.rewardId as any }
      : {}),
    title: state.title.trim() || "Untitled Burn Reward",
    description: state.description.trim(),
    badgeLabel: state.badgeLabel.trim(),
    passTheme: state.passTheme,
    rewardCategory: state.rewardCategory,
    ...(isDiscount
      ? {
          discountMode: state.discountMode,
          discountValue: numericDiscountValue,
          hasMaxCap:
            state.discountMode === "percentage" ? state.hasMaxCap : false,
          maxDiscountCap:
            state.discountMode === "percentage" && state.hasMaxCap
              ? numericMaxCap
              : undefined,
          minSpendAmount: numericMinSpend,
          discountScope: state.discountScope,
          eligibleCategories:
            state.discountScope === "specific_categories"
              ? state.eligibleCategories
              : undefined,
        }
      : {
          itemSelectionMode: state.itemSelectionMode,
          selectedItemIds:
            state.itemSelectionMode === "from_category"
              ? undefined
              : state.selectedItemIds,
          selectedCategoryNames: state.selectedCategoryNames,
          bundlePickCount:
            state.itemSelectionMode === "multi_choice_bundle"
              ? Math.max(1, Number(state.bundlePickCount) || 2)
              : undefined,
          visualAssetSource: state.visualAssetSource,
          customAssetUrl:
            state.visualAssetSource === "custom_banner"
              ? state.customAssetUrl.trim()
              : undefined,
        }),
    pointsCost: numericPoints,
    currentStep: targetStep,
    unlimitedClaims: state.unlimitedClaims,
    maxTotalClaims: state.unlimitedClaims ? undefined : numericMaxClaims,
    resetCadence: state.resetCadence,
    scheduledStartAt,
    scheduledEndAt,
    audienceSegment: state.audienceSegment,
    limits: {
      allowedTiers: state.allowedTiers,
      selectedCustomerPhones: state.selectedCustomerPhones,
      perCustomerLimit: state.perCustomerLimit,
      perOrderLimit: state.perOrderLimit,
      excludeAlcohol: state.excludeAlcohol,
      allowStackingWithEarn: state.allowStackingWithEarn,
      estimatedItemCost:
        state.rewardCategory === "item_redemption" &&
        state.estimatedItemCost !== ""
          ? Math.max(0, Number(state.estimatedItemCost) || 0)
          : undefined,
      claimChannels: state.claimChannels,
      orderTypes: state.orderTypes,
      claimValidityDays: state.claimValidityDays,
      verificationModes: state.verificationModes,
      availableDaysScope: state.availableDaysScope,
      availableDays: state.availableDays,
      shiftMode: state.shiftMode,
      shiftStartTime: state.shiftStartTime,
      shiftEndTime: state.shiftEndTime,
      scheduleMode: state.scheduleMode,
      startDate: state.startDate,
      endDate: state.endDate,
      startTime: state.startTime,
      endTime: state.endTime,
      hasEndDate: state.hasEndDate,
      timezone: state.timezone,
    },
  };
}

interface LoyaltyBurnWizardContextType {
  state: LoyaltyBurnWizardState;
  activeRewardId: string | null;
  getStepUrl: (step: number, overrideRewardId?: string | null) => string;
  updateState: (updates: Partial<LoyaltyBurnWizardState>) => void;
  saveDraftToBackend: (stepNumber?: number) => Promise<string | null>;
  activateBurnToBackend: () => Promise<{
    success: boolean;
    rewardId?: string;
    status?: "active" | "scheduled";
    error?: string;
  }>;
  resetState: () => void;
}

const LoyaltyBurnWizardContext =
  createContext<LoyaltyBurnWizardContextType | null>(null);

export function mergeBurnDocIntoState(
  prev: LoyaltyBurnWizardState,
  doc: Record<string, any>,
): LoyaltyBurnWizardState {
  const lim = (doc.limits as Record<string, any>) || {};
  const hasStartTs = typeof doc.scheduledStartAt === "number";
  const hasEndTs = typeof doc.scheduledEndAt === "number";

  return {
    ...prev,
    title: doc.title ?? prev.title,
    description: doc.description ?? "",
    badgeLabel: doc.badgeLabel ?? prev.badgeLabel,
    passTheme: doc.passTheme ?? prev.passTheme,
    rewardCategory: doc.rewardCategory ?? prev.rewardCategory,
    itemSelectionMode: doc.itemSelectionMode ?? prev.itemSelectionMode,
    selectedItemIds: Array.isArray(doc.selectedItemIds)
      ? doc.selectedItemIds
      : [],
    selectedCategoryNames: Array.isArray(doc.selectedCategoryNames)
      ? doc.selectedCategoryNames
      : [],
    bundlePickCount: doc.bundlePickCount ?? prev.bundlePickCount,
    visualAssetSource: doc.visualAssetSource ?? prev.visualAssetSource,
    customAssetUrl: doc.customAssetUrl ?? "",
    discountMode: doc.discountMode ?? prev.discountMode,
    discountValue:
      typeof doc.discountValue === "number"
        ? doc.discountValue
        : prev.discountValue,
    hasMaxCap:
      typeof doc.hasMaxCap === "boolean" ? doc.hasMaxCap : prev.hasMaxCap,
    maxDiscountCap:
      typeof doc.maxDiscountCap === "number"
        ? doc.maxDiscountCap
        : prev.maxDiscountCap,
    minSpendAmount:
      typeof doc.minSpendAmount === "number" ? doc.minSpendAmount : 0,
    discountScope: doc.discountScope ?? prev.discountScope,
    eligibleCategories: Array.isArray(doc.eligibleCategories)
      ? doc.eligibleCategories
      : [],
    pointsCost:
      typeof doc.pointsCost === "number" ? doc.pointsCost : prev.pointsCost,
    estimatedItemCost:
      typeof lim.estimatedItemCost === "number"
        ? lim.estimatedItemCost
        : prev.estimatedItemCost,
    audienceSegment:
      (doc.audienceSegment as BurnAudienceSegment) ?? prev.audienceSegment,
    allowedTiers: Array.isArray(lim.allowedTiers)
      ? lim.allowedTiers
      : prev.allowedTiers,
    selectedCustomerPhones: Array.isArray(lim.selectedCustomerPhones)
      ? lim.selectedCustomerPhones
      : [],
    unlimitedClaims:
      typeof doc.unlimitedClaims === "boolean"
        ? doc.unlimitedClaims
        : prev.unlimitedClaims,
    maxTotalClaims:
      typeof doc.maxTotalClaims === "number"
        ? doc.maxTotalClaims
        : prev.maxTotalClaims,
    resetCadence: (doc.resetCadence as BurnResetCadence) ?? prev.resetCadence,
    perCustomerLimit: lim.perCustomerLimit ?? prev.perCustomerLimit,
    perOrderLimit: lim.perOrderLimit ?? prev.perOrderLimit,
    excludeAlcohol:
      typeof lim.excludeAlcohol === "boolean"
        ? lim.excludeAlcohol
        : prev.excludeAlcohol,
    allowStackingWithEarn:
      typeof lim.allowStackingWithEarn === "boolean"
        ? lim.allowStackingWithEarn
        : prev.allowStackingWithEarn,
    claimChannels: lim.claimChannels ?? prev.claimChannels,
    orderTypes: lim.orderTypes ?? prev.orderTypes,
    claimValidityDays: lim.claimValidityDays ?? prev.claimValidityDays,
    verificationModes: lim.verificationModes ?? prev.verificationModes,
    availableDaysScope: lim.availableDaysScope ?? prev.availableDaysScope,
    availableDays: Array.isArray(lim.availableDays)
      ? lim.availableDays
      : prev.availableDays,
    shiftMode: lim.shiftMode === "time_window" ? "time_window" : "all_day",
    shiftStartTime: lim.shiftStartTime ?? prev.shiftStartTime,
    shiftEndTime: lim.shiftEndTime ?? prev.shiftEndTime,
    totalClaimsUsed:
      typeof doc.totalClaimsUsed === "number"
        ? doc.totalClaimsUsed
        : prev.totalClaimsUsed,
    scheduleMode: lim.scheduleMode ?? (hasStartTs ? "scheduled" : "immediate"),
    startDate: formatTimestampToDateInput(
      doc.scheduledStartAt,
      lim.startDate ?? prev.startDate,
    ),
    endDate: formatTimestampToDateInput(
      doc.scheduledEndAt,
      lim.endDate ?? prev.endDate,
    ),
    startTime: lim.startTime ?? prev.startTime,
    endTime: lim.endTime ?? prev.endTime,
    hasEndDate: typeof lim.hasEndDate === "boolean" ? lim.hasEndDate : hasEndTs,
    timezone: lim.timezone ?? prev.timezone,
    currentStep: doc.currentStep ?? prev.currentStep,
  };
}

export function LoyaltyBurnWizardProvider({
  children,
}: {
  children: ReactNode;
}) {
  const searchParams = useSearchParams();
  const rewardIdParam = searchParams.get("rewardId");
  const isNewParam = searchParams.get("new") === "1";

  const activeRewardFromDb = useQuery(
    (api.loyalty as any).getBurnRewardById,
    !isNewParam && rewardIdParam && rewardIdParam.length > 10
      ? { rewardId: rewardIdParam as any }
      : "skip",
  );

  const saveDraftMutation = useMutation(
    (api.loyalty as any).saveDraftBurnReward,
  );
  const activateBurnMutation = useMutation(
    (api.loyalty as any).activateBurnReward,
  );

  const [state, setState] = useState<LoyaltyBurnWizardState>(() => {
    if (isNewParam) {
      clearLoyaltyBurnWizardDraftStorage();
      return INITIAL_BURN_WIZARD_STATE;
    }
    if (activeRewardFromDb) {
      return mergeBurnDocIntoState(
        INITIAL_BURN_WIZARD_STATE,
        activeRewardFromDb,
      );
    }
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(BURN_LOCAL_STORAGE_KEY);
        if (stored) {
          return { ...INITIAL_BURN_WIZARD_STATE, ...JSON.parse(stored) };
        }
      } catch {}
    }
    return INITIAL_BURN_WIZARD_STATE;
  });

  const [activeRewardId, setActiveRewardId] = useState<string | null>(
    isNewParam
      ? null
      : rewardIdParam && rewardIdParam.length > 10
        ? rewardIdParam
        : null,
  );
  const activeRewardIdRef = useRef<string | null>(activeRewardId);
  const hydratedRewardKeyRef = useRef<string | null>(
    activeRewardFromDb && rewardIdParam ? rewardIdParam : null,
  );

  useEffect(() => {
    if (isNewParam) {
      activeRewardIdRef.current = null;
      setActiveRewardId(null);
      hydratedRewardKeyRef.current = null;
      clearLoyaltyBurnWizardDraftStorage();
      setState(INITIAL_BURN_WIZARD_STATE);
      return;
    }
    if (rewardIdParam && rewardIdParam.length > 10) {
      activeRewardIdRef.current = rewardIdParam;
      setActiveRewardId(rewardIdParam);
    }
  }, [rewardIdParam, isNewParam]);

  useEffect(() => {
    if (
      activeRewardFromDb &&
      rewardIdParam &&
      hydratedRewardKeyRef.current !== rewardIdParam
    ) {
      hydratedRewardKeyRef.current = rewardIdParam;
      setState((prev) => mergeBurnDocIntoState(prev, activeRewardFromDb));
    }
  }, [activeRewardFromDb, rewardIdParam]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(BURN_LOCAL_STORAGE_KEY, JSON.stringify(state));
      } catch {}
    }
  }, [state]);

  const updateState = useCallback(
    (updates: Partial<LoyaltyBurnWizardState>) => {
      setState((prev) => {
        const next = { ...prev, ...updates };
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(BURN_LOCAL_STORAGE_KEY, JSON.stringify(next));
          } catch {}
        }
        return next;
      });
    },
    [],
  );

  const getStepUrl = useCallback(
    (step: number, overrideRewardId?: string | null) => {
      const targetId =
        overrideRewardId !== undefined
          ? overrideRewardId
          : (rewardIdParam && rewardIdParam.length > 10
              ? rewardIdParam
              : null) ||
            activeRewardIdRef.current ||
            activeRewardId;
      return targetId && targetId.length > 10
        ? `/marketplace/loyalty/rewards/create?step=${step}&rewardId=${encodeURIComponent(targetId)}`
        : `/marketplace/loyalty/rewards/create?step=${step}`;
    },
    [rewardIdParam, activeRewardId],
  );

  const saveDraftToBackend = useCallback(
    async (stepNumber?: number): Promise<string | null> => {
      try {
        setState((prev) => ({ ...prev, isSaving: true }));
        const resolvedId =
          (rewardIdParam && rewardIdParam.length > 10 ? rewardIdParam : null) ||
          (activeRewardIdRef.current && activeRewardIdRef.current.length > 10
            ? activeRewardIdRef.current
            : null);

        const payload = buildSaveDraftBurnPayload(state, {
          rewardId: resolvedId,
          stepNumber,
        });

        const returnedId = await saveDraftMutation(payload);
        const normalizedId = returnedId ? String(returnedId) : resolvedId;
        if (normalizedId && normalizedId.length > 10) {
          hydratedRewardKeyRef.current = normalizedId;
          activeRewardIdRef.current = normalizedId;
          setActiveRewardId(normalizedId);
          return normalizedId;
        }
        return null;
      } catch (err) {
        console.warn("Notice: saveDraftBurnReward failed:", err);
        return null;
      } finally {
        setState((prev) => ({ ...prev, isSaving: false }));
      }
    },
    [saveDraftMutation, state, rewardIdParam],
  );

  const activateBurnToBackend = useCallback(async () => {
    try {
      setState((prev) => ({ ...prev, isActivating: true }));
      const draftId = await saveDraftToBackend(6);
      const targetId = draftId || activeRewardIdRef.current || activeRewardId;
      if (!targetId) {
        return {
          success: false,
          error: "Could not save draft before activation.",
        };
      }
      const res = await activateBurnMutation({
        rewardId: targetId as any,
        pointsCost: Math.max(1, Number(state.pointsCost) || 250),
      });
      clearLoyaltyBurnWizardDraftStorage();
      return {
        success: Boolean(res?.success),
        rewardId: res?.rewardId ? String(res.rewardId) : targetId,
        status: res?.status as "active" | "scheduled" | undefined,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || "Failed to publish reward.",
      };
    } finally {
      setState((prev) => ({ ...prev, isActivating: false }));
    }
  }, [
    activateBurnMutation,
    activeRewardId,
    saveDraftToBackend,
    state.pointsCost,
  ]);

  const resetState = useCallback(() => {
    activeRewardIdRef.current = null;
    setActiveRewardId(null);
    hydratedRewardKeyRef.current = null;
    setState(INITIAL_BURN_WIZARD_STATE);
    clearLoyaltyBurnWizardDraftStorage();
  }, []);

  return (
    <LoyaltyBurnWizardContext.Provider
      value={{
        state,
        activeRewardId,
        getStepUrl,
        updateState,
        saveDraftToBackend,
        activateBurnToBackend,
        resetState,
      }}
    >
      {children}
    </LoyaltyBurnWizardContext.Provider>
  );
}

export function useLoyaltyBurnWizard() {
  const ctx = useContext(LoyaltyBurnWizardContext);
  if (!ctx) {
    return {
      state: INITIAL_BURN_WIZARD_STATE,
      activeRewardId: null,
      getStepUrl: (step: number) =>
        `/marketplace/loyalty/rewards/create?step=${step}`,
      updateState: () => {},
      saveDraftToBackend: async () => null,
      activateBurnToBackend: async () => ({ success: false }),
      resetState: () => {},
    };
  }
  return ctx;
}
