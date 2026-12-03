"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useMemo,
  ReactNode,
  useCallback,
} from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export type CustomerSegment =
  "all" | "first_time" | "returning" | "loyalty_members" | "selected_custom";

export type EarningActionType = "amount" | "first-order" | "special-days";
export type SpendingMode = "multiple" | "single";
export type ScheduleFrequency = "weekly" | "dates" | "range";
export type TimeScope = "all" | "custom";
export type BonusModel = "double" | "fixed" | "total";
export type OrderType = "dine_in" | "takeaway" | "delivery";
export type OrderingChannel = "qr" | "cashier" | "online";
export type BranchScope = "all" | "selected";
export type MenuScopeMode = "all" | "categories" | "items" | "exclude_items";
export type BillCalculationMode = "food_and_drink" | "final_bill";

export interface SpendingTier {
  id: string;
  minAmount: number | "";
  points: number | "";
  multiplierLabel?: string;
}

export interface LoyaltyWizardState {
  // Step 1: Customer Base & Offer Identity
  ruleName: string;
  ruleDescription: string;
  customerSegment: CustomerSegment;
  selectedCustomerPhones: string[];

  // Step 2: How Customers Earn
  actionType: EarningActionType;
  spendingMode: SpendingMode;
  amountTiers: SpendingTier[];
  singleRateSpend: number | "";
  singleRatePoints: number | "";
  firstOrderBonusPoints: number | "";
  firstOrderMinSpend: number | "";
  scheduleFreq: ScheduleFrequency;
  selectedDays: string[];
  specificDates?: string[];
  dateRangeStart?: string;
  dateRangeEnd?: string;
  timeScope: TimeScope;
  startTime: string;
  endTime: string;
  bonusModel: BonusModel;
  bonusFixedPoints: number | "";
  specialDaysTiers: SpendingTier[];
  timezone?: string;

  // Step 3: Which Orders Count
  orderTypes: Record<OrderType, boolean>;
  channels: Record<OrderingChannel, boolean>;
  branchScope: BranchScope;
  selectedBranches: string[];
  menuScopeMode: MenuScopeMode;
  selectedItemIds: string[];
  selectedCategories: string[];
  billCalcMode: BillCalculationMode;
  excludeTaxes: boolean;
  excludeServiceCharges: boolean;
  excludePackagingFees: boolean;

  // Step 4: Conditions & POS Guardrails
  minOrderSpend: number;
  requireSuccessfulPayment: boolean;
  allowDiscountedOrders: boolean;
  excludeCancelledOrders: boolean;
  refundDeduction: boolean;

  // Step 5: Dates, Limits & Execution
  scheduleType: "range" | "immediate" | "ongoing";
  startDate: string;
  endDate: string;
  step5StartTime: string;
  step5EndTime: string;
  unlimitedOrders: boolean;
  maxTotalOrders: number | "";
  unlimitedPoints: boolean;
  maxTotalPoints: number | "";
  customerLimitType: "once" | "multiple";
  ordersPerDayLimit: number | "unlimited";
  totalOrdersPerCustomer: number | "unlimited";
  autoActivateOnStart: boolean;

  // Meta
  currentStep: number;
  isSaving: boolean;
}

/**
 * Computes the effective Step 1/Level 1 minimum order spend threshold from Step 2
 * so saving/activating from any step never leaves a stale default `minOrderSpend`.
 */
export function deriveEffectiveMinOrderSpend(
  state: Pick<
    LoyaltyWizardState,
    | "actionType"
    | "spendingMode"
    | "firstOrderMinSpend"
    | "singleRateSpend"
    | "amountTiers"
    | "specialDaysTiers"
    | "minOrderSpend"
  >,
): number {
  if (state.actionType === "first-order") {
    const foMin = Number(state.firstOrderMinSpend);
    if (!Number.isNaN(foMin) && foMin >= 0 && state.firstOrderMinSpend !== "") {
      return foMin;
    }
  }
  if (state.actionType === "amount" && state.spendingMode === "single") {
    const singleMin = Number(state.singleRateSpend);
    if (!Number.isNaN(singleMin) && singleMin > 0) {
      return singleMin;
    }
  }
  const activeTiers =
    state.actionType === "special-days" ? state.specialDaysTiers : state.amountTiers;
  const numericMins = (activeTiers || [])
    .map((t) => Number(t.minAmount))
    .filter((v) => !Number.isNaN(v) && v > 0);
  if (numericMins.length > 0) {
    return Math.min(...numericMins);
  }
  const wizMin = Number(state.minOrderSpend);
  return !Number.isNaN(wizMin) && wizMin >= 0 ? wizMin : 0;
}

const DEFAULT_AMOUNT_TIERS: SpendingTier[] = [
  { id: "tier-1", minAmount: 1000, points: 100 },
  { id: "tier-2", minAmount: 2000, points: 200 },
  { id: "tier-3", minAmount: 3000, points: 300 },
];

const DEFAULT_SPECIAL_DAYS_TIERS: SpendingTier[] = [
  { id: "tier-1", minAmount: 1000, points: 100, multiplierLabel: "2x" },
  { id: "tier-2", minAmount: 2000, points: 200, multiplierLabel: "2.5x" },
  { id: "tier-3", minAmount: 3000, points: 300, multiplierLabel: "3x" },
];

export const INITIAL_WIZARD_STATE: LoyaltyWizardState = {
  ruleName: "High Value Order Bonus",
  ruleDescription:
    "Reward customers with bonus points when they reach qualifying order totals.",
  customerSegment: "all",
  selectedCustomerPhones: [],

  actionType: "special-days",
  spendingMode: "multiple",
  amountTiers: DEFAULT_AMOUNT_TIERS,
  singleRateSpend: 100,
  singleRatePoints: 10,
  firstOrderBonusPoints: 150,
  firstOrderMinSpend: 500,
  scheduleFreq: "weekly",
  selectedDays: ["Wed", "Fri"],
  specificDates: [],
  dateRangeStart: "2026-11-20",
  dateRangeEnd: "2026-12-31",
  timeScope: "custom",
  startTime: "05:00 PM",
  endTime: "10:00 PM",
  bonusModel: "double",
  bonusFixedPoints: 50,
  specialDaysTiers: DEFAULT_SPECIAL_DAYS_TIERS,
  timezone: "Asia/Kolkata",

  orderTypes: {
    dine_in: true,
    takeaway: true,
    delivery: false,
  },
  channels: {
    qr: true,
    cashier: true,
    online: true,
  },
  branchScope: "all",
  selectedBranches: [],
  menuScopeMode: "items",
  selectedItemIds: [],
  selectedCategories: [],
  billCalcMode: "food_and_drink",
  excludeTaxes: true,
  excludeServiceCharges: true,
  excludePackagingFees: true,

  minOrderSpend: 1000,
  requireSuccessfulPayment: true,
  allowDiscountedOrders: true,
  excludeCancelledOrders: true,
  refundDeduction: true,

  scheduleType: "range",
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  step5StartTime: "10:00 AM",
  step5EndTime: "11:59 PM",
  unlimitedOrders: false,
  maxTotalOrders: 1000,
  unlimitedPoints: false,
  maxTotalPoints: 200000,
  customerLimitType: "multiple",
  ordersPerDayLimit: 1,
  totalOrdersPerCustomer: 10,
  autoActivateOnStart: true,

  currentStep: 1,
  isSaving: false,
};

const LOCAL_STORAGE_KEY = "prest_loyalty_rule_wizard_draft_v1";

export function clearLoyaltyWizardDraftStorage() {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {}
  }
}

interface LoyaltyWizardContextType {
  state: LoyaltyWizardState;
  activeRuleId: string | null;
  getStepUrl: (step: number, overrideRuleId?: string | null) => string;
  updateState: (updates: Partial<LoyaltyWizardState>) => void;
  saveDraftToBackend: (stepNumber?: number) => Promise<string | null>;
  resetState: () => void;
}

const LoyaltyWizardContext = createContext<LoyaltyWizardContextType | null>(
  null,
);

export function LoyaltyWizardProvider({ children }: { children: ReactNode }) {
  const searchParams = useSearchParams();
  const ruleIdParam = searchParams?.get("ruleId") || searchParams?.get("id");
  const isNewParam = searchParams?.get("new") === "1";

  const [state, setState] = useState<LoyaltyWizardState>(() => {
    if (typeof window !== "undefined" && !isNewParam && ruleIdParam) {
      try {
        const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            ...INITIAL_WIZARD_STATE,
            ...parsed,
            customerLimitType:
              parsed?.customerLimitType === "once" ? "once" : "multiple",
          };
        }
      } catch (e) {
        console.warn("Failed to load loyalty wizard draft from storage:", e);
      }
    }
    return INITIAL_WIZARD_STATE;
  });

  const [activeRuleId, setActiveRuleId] = useState<string | null>(
    ruleIdParam && ruleIdParam.length > 10 ? ruleIdParam : null,
  );
  const activeRuleIdRef = useRef<string | null>(
    ruleIdParam && ruleIdParam.length > 10 ? ruleIdParam : null,
  );

  // Convex mutations & queries
  const saveDraftMutation = useMutation((api.loyalty as any).saveDraftRule);
  const allRulesFromDb = useQuery((api.loyalty as any).listLoyaltyRules, {});

  const activeRuleFromDb = useMemo(() => {
    if (ruleIdParam && allRulesFromDb && allRulesFromDb.length > 0) {
      return (
        allRulesFromDb.find(
          (r: any) => r._id === ruleIdParam || r.id === ruleIdParam,
        ) || null
      );
    }
    return null;
  }, [ruleIdParam, allRulesFromDb]);

  const hydratedRuleKeyRef = useRef<string | null>(null);
  const handledNewSessionRef = useRef(false);

  // Reset cleanly whenever starting a brand-new points offer (?new=1)
  useEffect(() => {
    if (isNewParam && !ruleIdParam) {
      if (!handledNewSessionRef.current) {
        handledNewSessionRef.current = true;
        hydratedRuleKeyRef.current = null;
        activeRuleIdRef.current = null;
        setActiveRuleId(null);
        setState(INITIAL_WIZARD_STATE);
        clearLoyaltyWizardDraftStorage();
      }
    } else {
      handledNewSessionRef.current = false;
    }
  }, [isNewParam, ruleIdParam]);

  // Keep activeRuleId synced when editing or navigating between steps with ?ruleId=...
  useEffect(() => {
    if (ruleIdParam && ruleIdParam.length > 10) {
      activeRuleIdRef.current = ruleIdParam;
      setActiveRuleId(ruleIdParam);
    }
  }, [ruleIdParam]);

  // Load targeted rule if editing an existing draft or rule (?ruleId=...)
  useEffect(() => {
    if (
      ruleIdParam &&
      activeRuleFromDb &&
      hydratedRuleKeyRef.current !== ruleIdParam
    ) {
      hydratedRuleKeyRef.current = ruleIdParam;
      const parsedStored: Partial<LoyaltyWizardState> | null = null;

      setState((prev) => {
        const cfg = activeRuleFromDb.actionConfig || {};
        const scope = activeRuleFromDb.orderScope || {};
        const cond = activeRuleFromDb.conditions || {};
        const lim = activeRuleFromDb.limits || {};
        return {
          ...prev,
          ruleName:
            (ruleIdParam ? activeRuleFromDb.ruleName : (parsedStored?.ruleName ?? activeRuleFromDb.ruleName)) ?? prev.ruleName,
          ruleDescription:
            (ruleIdParam ? activeRuleFromDb.description : (parsedStored?.ruleDescription ?? activeRuleFromDb.description)) ??
            prev.ruleDescription,
          customerSegment:
            (((ruleIdParam
              ? activeRuleFromDb.customerSegment
              : (parsedStored?.customerSegment || activeRuleFromDb.customerSegment))) as CustomerSegment) ||
            prev.customerSegment,
          actionType:
            (((ruleIdParam
              ? activeRuleFromDb.actionType
              : (parsedStored?.actionType || activeRuleFromDb.actionType))) as EarningActionType) ||
            prev.actionType,
          spendingMode:
            parsedStored?.spendingMode ?? cfg.spendingMode ?? prev.spendingMode,
          amountTiers:
            parsedStored?.amountTiers ?? cfg.amountTiers ?? prev.amountTiers,
          singleRateSpend:
            parsedStored?.singleRateSpend ??
            cfg.singleRateSpend ??
            prev.singleRateSpend,
          singleRatePoints:
            parsedStored?.singleRatePoints ??
            cfg.singleRatePoints ??
            prev.singleRatePoints,
          firstOrderBonusPoints:
            parsedStored?.firstOrderBonusPoints ??
            cfg.firstOrderBonusPoints ??
            prev.firstOrderBonusPoints,
          firstOrderMinSpend:
            parsedStored?.firstOrderMinSpend ??
            cfg.firstOrderMinSpend ??
            prev.firstOrderMinSpend,
          scheduleFreq:
            parsedStored?.scheduleFreq ?? cfg.scheduleFreq ?? prev.scheduleFreq,
          selectedDays:
            parsedStored?.selectedDays ?? cfg.selectedDays ?? prev.selectedDays,
          specificDates:
            parsedStored?.specificDates ??
            cfg.specificDates ??
            prev.specificDates ??
            [],
          dateRangeStart:
            parsedStored?.dateRangeStart ??
            cfg.dateRangeStart ??
            prev.dateRangeStart ??
            "2026-11-20",
          dateRangeEnd:
            parsedStored?.dateRangeEnd ??
            cfg.dateRangeEnd ??
            prev.dateRangeEnd ??
            "2026-12-31",
          timeScope: parsedStored?.timeScope ?? cfg.timeScope ?? prev.timeScope,
          startTime: parsedStored?.startTime ?? cfg.startTime ?? prev.startTime,
          endTime: parsedStored?.endTime ?? cfg.endTime ?? prev.endTime,
          bonusModel:
            parsedStored?.bonusModel ?? cfg.bonusModel ?? prev.bonusModel,
          bonusFixedPoints:
            parsedStored?.bonusFixedPoints ??
            cfg.bonusFixedPoints ??
            prev.bonusFixedPoints,
          specialDaysTiers:
            parsedStored?.specialDaysTiers ??
            cfg.specialDaysTiers ??
            prev.specialDaysTiers,
          timezone: parsedStored?.timezone ?? cfg.timezone ?? prev.timezone,
          orderTypes:
            parsedStored?.orderTypes ?? scope.orderTypes ?? prev.orderTypes,
          channels: parsedStored?.channels ?? scope.channels ?? prev.channels,
          branchScope:
            parsedStored?.branchScope ?? scope.branchScope ?? prev.branchScope,
          selectedBranches:
            parsedStored?.selectedBranches ??
            scope.selectedBranches ??
            prev.selectedBranches,
          menuScopeMode:
            parsedStored?.menuScopeMode ??
            scope.menuScopeMode ??
            prev.menuScopeMode,
          selectedItemIds:
            (parsedStored?.selectedItemIds && parsedStored.selectedItemIds.length > 0)
              ? parsedStored.selectedItemIds
              : (scope.selectedItemIds && scope.selectedItemIds.length > 0)
                ? scope.selectedItemIds
                : (parsedStored?.selectedItemIds ?? scope.selectedItemIds ?? prev.selectedItemIds),
          selectedCategories:
            (parsedStored?.selectedCategories && parsedStored.selectedCategories.length > 0)
              ? parsedStored.selectedCategories
              : (scope.selectedCategories && scope.selectedCategories.length > 0)
                ? scope.selectedCategories
                : (parsedStored?.selectedCategories ?? scope.selectedCategories ?? prev.selectedCategories),
          billCalcMode:
            parsedStored?.billCalcMode ??
            scope.billCalcMode ??
            prev.billCalcMode,
          excludeTaxes:
            parsedStored?.excludeTaxes ??
            scope.exclusions?.excludeTaxes ??
            prev.excludeTaxes,
          excludeServiceCharges:
            parsedStored?.excludeServiceCharges ??
            scope.exclusions?.excludeServiceCharges ??
            prev.excludeServiceCharges,
          excludePackagingFees:
            parsedStored?.excludePackagingFees ??
            scope.exclusions?.excludePackagingFees ??
            prev.excludePackagingFees,
          minOrderSpend:
            parsedStored?.minOrderSpend ??
            cond.minOrderSpend ??
            prev.minOrderSpend,
          selectedCustomerPhones:
            parsedStored?.selectedCustomerPhones ??
            cond.selectedCustomerPhones ??
            scope.selectedCustomerPhones ??
            prev.selectedCustomerPhones ??
            [],
          requireSuccessfulPayment:
            parsedStored?.requireSuccessfulPayment ??
            cond.requireSuccessfulPayment ??
            prev.requireSuccessfulPayment,
          allowDiscountedOrders:
            parsedStored?.allowDiscountedOrders ??
            cond.allowDiscountedOrders ??
            prev.allowDiscountedOrders,
          excludeCancelledOrders:
            parsedStored?.excludeCancelledOrders ??
            cond.excludeCancelledOrders ??
            prev.excludeCancelledOrders,
          refundDeduction:
            parsedStored?.refundDeduction ??
            cond.refundDeduction ??
            prev.refundDeduction,
          scheduleType:
            parsedStored?.scheduleType ?? lim.scheduleType ?? prev.scheduleType,
          startDate:
            parsedStored?.startDate ?? lim.startDate ?? prev.startDate,
          endDate:
            parsedStored?.endDate ?? lim.endDate ?? prev.endDate,
          step5StartTime:
            parsedStored?.step5StartTime ?? lim.startTime ?? prev.step5StartTime,
          step5EndTime:
            parsedStored?.step5EndTime ?? lim.endTime ?? prev.step5EndTime,
          unlimitedOrders:
            parsedStored?.unlimitedOrders ?? lim.unlimitedOrders ?? prev.unlimitedOrders,
          maxTotalOrders:
            parsedStored?.maxTotalOrders ?? lim.maxTotalOrders ?? prev.maxTotalOrders,
          unlimitedPoints:
            parsedStored?.unlimitedPoints ?? lim.unlimitedPoints ?? prev.unlimitedPoints,
          maxTotalPoints:
            parsedStored?.maxTotalPoints ?? lim.maxTotalPoints ?? prev.maxTotalPoints,
          customerLimitType:
            (parsedStored?.customerLimitType ??
              lim.customerLimitType ??
              prev.customerLimitType) === "once"
              ? "once"
              : "multiple",
          ordersPerDayLimit:
            parsedStored?.ordersPerDayLimit ?? lim.ordersPerDayLimit ?? prev.ordersPerDayLimit,
          totalOrdersPerCustomer:
            parsedStored?.totalOrdersPerCustomer ?? lim.totalOrdersPerCustomer ?? prev.totalOrdersPerCustomer,
          autoActivateOnStart:
            parsedStored?.autoActivateOnStart ?? lim.autoActivateOnStart ?? prev.autoActivateOnStart,
          currentStep:
            parsedStored?.currentStep ??
            activeRuleFromDb.currentStep ??
            prev.currentStep,
        };
      });
    }
  }, [activeRuleFromDb, ruleIdParam]);

  // Sync to localStorage on state changes
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
      } catch (e) {
        console.warn("Failed to save loyalty wizard state to storage:", e);
      }
    }
  }, [state]);

  const updateState = useCallback((updates: Partial<LoyaltyWizardState>) => {
    setState((prev) => {
      const next = { ...prev, ...updates };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  }, []);

  const getStepUrl = useCallback(
    (step: number, overrideRuleId?: string | null) => {
      const targetId =
        overrideRuleId !== undefined
          ? overrideRuleId
          : (ruleIdParam && ruleIdParam.length > 10 ? ruleIdParam : null) ||
            activeRuleIdRef.current ||
            activeRuleId;
      return targetId && targetId.length > 10
        ? `/marketplace/loyalty/create?step=${step}&ruleId=${encodeURIComponent(targetId)}`
        : `/marketplace/loyalty/create?step=${step}`;
    },
    [ruleIdParam, activeRuleId],
  );

  const saveDraftToBackend = useCallback(
    async (stepNumber?: number): Promise<string | null> => {
      try {
        setState((prev) => ({ ...prev, isSaving: true }));
        const targetStep = stepNumber ?? state.currentStep;
        const resolvedRuleId =
          (ruleIdParam && typeof ruleIdParam === "string" && ruleIdParam.length > 10
            ? ruleIdParam
            : null) ||
          (activeRuleIdRef.current && activeRuleIdRef.current.length > 10
            ? activeRuleIdRef.current
            : null);

        const res = await saveDraftMutation({
          ruleId: resolvedRuleId ? (resolvedRuleId as any) : undefined,
          ruleName: state.ruleName,
          description: state.ruleDescription,
          customerSegment: state.customerSegment,
          actionType: state.actionType,
          actionConfig: {
            spendingMode: state.spendingMode,
            amountTiers: state.amountTiers,
            singleRateSpend: state.singleRateSpend,
            singleRatePoints: state.singleRatePoints,
            firstOrderBonusPoints: state.firstOrderBonusPoints,
            firstOrderMinSpend: state.firstOrderMinSpend,
            scheduleFreq: state.scheduleFreq,
            selectedDays: state.selectedDays,
            specificDates: state.specificDates ?? [],
            dateRangeStart: state.dateRangeStart ?? "2026-11-20",
            dateRangeEnd: state.dateRangeEnd ?? "2026-12-31",
            timeScope: state.timeScope,
            startTime: state.startTime,
            endTime: state.endTime,
            bonusModel: state.bonusModel,
            bonusFixedPoints: state.bonusFixedPoints,
            specialDaysTiers: state.specialDaysTiers,
            timezone: state.timezone || "Asia/Kolkata",
          },
          orderScope: {
            orderTypes: state.orderTypes,
            channels: state.channels,
            branchScope: state.branchScope,
            selectedBranches: state.selectedBranches,
            menuScopeMode: state.menuScopeMode,
            selectedItemIds: state.selectedItemIds,
            selectedCategories: state.selectedCategories,
            billCalcMode: state.billCalcMode,
            exclusions: {
              excludeTaxes: state.excludeTaxes,
              excludeServiceCharges: state.excludeServiceCharges,
              excludePackagingFees: state.excludePackagingFees,
            },
          },
          conditions: {
            minOrderSpend: deriveEffectiveMinOrderSpend(state),
            requireSuccessfulPayment: state.requireSuccessfulPayment,
            allowDiscountedOrders: state.allowDiscountedOrders,
            excludeCancelledOrders: state.excludeCancelledOrders,
            refundDeduction: state.refundDeduction,
            selectedCustomerPhones: state.selectedCustomerPhones ?? [],
          },
          limits: {
            scheduleType: state.scheduleType,
            startDate: state.startDate,
            endDate: state.endDate,
            startTime: state.step5StartTime,
            endTime: state.step5EndTime,
            timezone: state.timezone || "Asia/Kolkata",
            unlimitedOrders: state.unlimitedOrders,
            maxTotalOrders: state.maxTotalOrders,
            unlimitedPoints: state.unlimitedPoints,
            maxTotalPoints: state.maxTotalPoints,
            customerLimitType: state.customerLimitType,
            ordersPerDayLimit: state.ordersPerDayLimit,
            totalOrdersPerCustomer: state.totalOrdersPerCustomer,
            autoActivateOnStart: state.autoActivateOnStart,
          },
          currentStep: targetStep,
        });

        const returnedRuleId = res?.ruleId ? String(res.ruleId) : resolvedRuleId;
        if (returnedRuleId && returnedRuleId.length > 10) {
          hydratedRuleKeyRef.current = returnedRuleId;
          activeRuleIdRef.current = returnedRuleId;
          setActiveRuleId(returnedRuleId);
          return returnedRuleId;
        }
        return null;
      } catch (err) {
        console.warn(
          "Notice: saveDraftToBackend caught error (offline or mock):",
          err,
        );
        return null;
      } finally {
        setState((prev) => ({ ...prev, isSaving: false }));
      }
    },
    [saveDraftMutation, state, ruleIdParam],
  );

  const resetState = useCallback(() => {
    activeRuleIdRef.current = null;
    setActiveRuleId(null);
    hydratedRuleKeyRef.current = null;
    setState(INITIAL_WIZARD_STATE);
    clearLoyaltyWizardDraftStorage();
  }, []);

  return (
    <LoyaltyWizardContext.Provider
      value={{
        state,
        activeRuleId,
        getStepUrl,
        updateState,
        saveDraftToBackend,
        resetState,
      }}
    >
      {children}
    </LoyaltyWizardContext.Provider>
  );
}

export function useLoyaltyWizard() {
  const context = useContext(LoyaltyWizardContext);
  if (!context) {
    // Return fallback context for isolated component testing
    return {
      state: INITIAL_WIZARD_STATE,
      activeRuleId: null,
      getStepUrl: (step: number) => `/marketplace/loyalty/create?step=${step}`,
      updateState: () => {},
      saveDraftToBackend: async () => null,
      resetState: () => {},
    };
  }
  return context;
}
