"use client";

import { useMemo } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export interface LoyaltyMasterChannels {
  pos: boolean;
  tableQr: boolean;
  takeaway: boolean;
  delivery: boolean;
}

export interface LoyaltyMasterSettingsSummary {
  pointsAmount: number;
  currencyValue: number;
  pointValueRatio: number;
  minPointsThreshold: number;
  minSpendAmount: number;
  rupeeCeiling: number;
  currencyName: string;
  channels: LoyaltyMasterChannels;
  allowWithGiftCards: boolean;
  isConfigured: boolean;
  isSetupMissing: boolean;
  pointsToCurrency: (points: number) => number;
  formatCurrencyAmount: (amount: number, decimals?: number) => string;
  formatRatioLabel: (
    currencySymbol: string,
    options?: { unit?: "pts" | "Pts" | "Points"; decimals?: number }
  ) => string;
}

const DEFAULT_CHANNELS: LoyaltyMasterChannels = {
  pos: true,
  tableQr: true,
  takeaway: true,
  delivery: true,
};

/**
 * Resolves live Master Loyalty Settings (point valuation, thresholds, channels)
 * from Convex so rule creation, simulation, dashboard, and analytics never rely
 * on hardcoded conversion ratios.
 */
export function useLoyaltyMasterSettings(
  explicitOrgId?: string
): LoyaltyMasterSettingsSummary {
  const savedData = useQuery(
    (api.loyalty as any).getLoyaltyRedemptionSettings,
    explicitOrgId ? { explicitOrgId } : {}
  );

  return useMemo(() => {
    const s = savedData?.settings;
    const rawPts = Number(s?.ratio?.pointsAmount);
    const rawVal = Number(s?.ratio?.currencyValue);
    const pointsAmount = Number.isFinite(rawPts) && rawPts > 0 ? rawPts : 10;
    const currencyValue = Number.isFinite(rawVal) && rawVal > 0 ? rawVal : 1;
    const pointValueRatio = currencyValue / pointsAmount;

    const minPointsThreshold =
      Number(s?.minPointsThreshold) > 0 ? Number(s.minPointsThreshold) : 100;
    const minSpendAmount =
      Number(s?.minSpend?.amount) >= 0 ? Number(s.minSpend.amount) : 500;
    const rupeeCeiling =
      Number(s?.rupeeCeiling?.amount) > 0 ? Number(s.rupeeCeiling.amount) : 500;
    const currencyName = (s?.currencyName || "Points").trim() || "Points";
    const channels: LoyaltyMasterChannels = {
      pos: s?.channels?.pos !== false,
      tableQr: s?.channels?.tableQr !== false,
      takeaway: s?.channels?.takeaway !== false,
      delivery: s?.channels?.delivery !== false,
    };
    const allowWithGiftCards = Boolean(
      s?.conditions?.allowWithGiftCards ?? s?.allowWithGiftCards ?? true,
    );
    const isConfigured = Boolean(savedData?.isConfigured);
    const isSetupMissing = Boolean(
      savedData &&
        typeof savedData === "object" &&
        !Array.isArray(savedData) &&
        savedData.isConfigured === false
    );

    const pointsToCurrency = (points: number): number => {
      const numericPts = Number(points);
      if (!Number.isFinite(numericPts) || numericPts <= 0) return 0;
      return numericPts * pointValueRatio;
    };

    const formatCurrencyAmount = (amount: number, decimals = 2): string => {
      if (!Number.isFinite(amount)) return "0";
      if (decimals === 0 || Number.isInteger(amount)) {
        return Number.isInteger(amount)
          ? amount.toLocaleString()
          : amount.toFixed(decimals);
      }
      return amount.toFixed(decimals);
    };

    const formatRatioLabel = (
      currencySymbol: string,
      options?: { unit?: "pts" | "Pts" | "Points"; decimals?: number }
    ): string => {
      const unit = options?.unit ?? "Points";
      const decimals = options?.decimals ?? 2;
      const ptsLabel = Number.isInteger(pointsAmount)
        ? String(pointsAmount)
        : pointsAmount.toFixed(2);
      const valLabel =
        decimals === 0 && Number.isInteger(currencyValue)
          ? String(currencyValue)
          : currencyValue.toFixed(decimals === 0 ? 2 : decimals);
      return `${ptsLabel} ${unit} = ${currencySymbol}${valLabel}`;
    };

    return {
      pointsAmount,
      currencyValue,
      pointValueRatio,
      minPointsThreshold,
      minSpendAmount,
      rupeeCeiling,
      currencyName,
      channels: s?.channels ? channels : DEFAULT_CHANNELS,
      allowWithGiftCards,
      isConfigured,
      isSetupMissing,
      pointsToCurrency,
      formatCurrencyAmount,
      formatRatioLabel,
    };
  }, [savedData]);
}
