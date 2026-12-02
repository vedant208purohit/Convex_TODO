/**
 * Centralized Voucher Validation and Financial Invariants Authority
 *
 * Implements strict business rules, safe integer arithmetic in minor units,
 * date-time validations, and effective lifecycle status derivation.
 */

export const ALLOWED_OFFER_CATEGORIES = [
  "promotional",
  "seasonal",
  "gift",
  "loyalty",
  "event",
  "general",
] as const;

export const ALLOWED_SALES_CHANNELS = [
  "DineIn",
  "TakeAway",
  "Delivery",
  "ScheduledPickup",
  "ScheduledDelivery",
  "QROrdering",
  "POS",
] as const;

const SALES_CHANNEL_ALIASES: Record<string, string> = {
  dinein: "DineIn",
  "dine in": "DineIn",
  dine_in: "DineIn",
  "dine-in": "DineIn",
  takeaway: "TakeAway",
  "take away": "TakeAway",
  take_away: "TakeAway",
  "take-away": "TakeAway",
  delivery: "Delivery",
  scheduledpickup: "ScheduledPickup",
  "scheduled pickup": "ScheduledPickup",
  scheduled_pickup: "ScheduledPickup",
  "scheduled-pickup": "ScheduledPickup",
  scheduleddelivery: "ScheduledDelivery",
  "scheduled delivery": "ScheduledDelivery",
  scheduled_delivery: "ScheduledDelivery",
  "scheduled-delivery": "ScheduledDelivery",
  qrordering: "QROrdering",
  "qr ordering": "QROrdering",
  qr_ordering: "QROrdering",
  "qr-ordering": "QROrdering",
  customerwebsite: "QROrdering",
  "customer website": "QROrdering",
  customer_website: "QROrdering",
  web: "QROrdering",
  pos: "POS",
  cashierpos: "POS",
  "cashier pos": "POS",
  cashier_pos: "POS",
};

const ALL_EXPANDED_SALES_CHANNELS = [
  "DineIn",
  "TakeAway",
  "Delivery",
  "QROrdering",
  "POS",
] as const;

/**
 * Normalizes a single sales channel label or legacy alias into its canonical form.
 */
export function normalizeSalesChannel(ch: string): string {
  const trimmed = ch.trim();
  const key = trimmed.toLowerCase();
  return SALES_CHANNEL_ALIASES[key] ?? trimmed;
}

/**
 * Normalizes and deduplicates an array of sales channels, expanding "all".
 */
export function normalizeSalesChannels(channels: string[]): string[] {
  const normalized: string[] = [];
  const seen = new Set<string>();

  for (const ch of channels) {
    const trimmed = ch.trim();
    if (!trimmed) continue;

    if (trimmed.toLowerCase() === "all") {
      for (const expanded of ALL_EXPANDED_SALES_CHANNELS) {
        if (!seen.has(expanded)) {
          seen.add(expanded);
          normalized.push(expanded);
        }
      }
      continue;
    }

    const canonical = normalizeSalesChannel(trimmed);
    if (!seen.has(canonical)) {
      seen.add(canonical);
      normalized.push(canonical);
    }
  }

  return normalized;
}

export const ALLOWED_CUSTOMER_ELIGIBILITY = [
  "all",
  "new_customers",
  "vip",
  "registered_only",
] as const;

export interface VoucherOfferInput {
  internalName?: string;
  customerDisplayName?: string;
  internalDescription?: string;
  customerDescription?: string;
  voucherImageUrl?: string;
  category?: string;
  purchasePrice?: number;
  baseVoucherValue?: number;
  bonusValue?: number;
  currency?: string;
  redemptionConfig?: {
    partialRedemption?: boolean;
    multipleRedemptions?: boolean;
    minimumOrderValue?: number;
    minimumRedemptionAmount?: number;
    maximumRedemptionAmountPerOrder?: number;
    multipleVouchersPerOrder?: boolean;
    allowWithOtherPromotions?: boolean;
    allowWithCoupons?: boolean;
    entireStoreEligible?: boolean;
    applicableBranches?: string[];
    applicableSalesChannels?: string[];
    selectedCategoryIds?: any[];
    selectedItemIds?: any[];
    excludedCategoryIds?: any[];
    excludedItemIds?: any[];
  };
  validityConfig?: {
    offerStartDate?: number;
    offerEndDate?: number;
    offerStartTime?: string;
    offerEndTime?: string;
    validityType?: "relative" | "fixed" | "no_expiry";
    validityDurationDays?: number;
    fixedExpiryDate?: number;
    totalIssueLimit?: number;
    maxPurchasesPerCustomer?: number;
    maxVouchersPerOrder?: number;
    customerEligibility?: string;
  };
  giftingConfig?: {
    selfPurchaseEnabled?: boolean;
    giftingEnabled?: boolean;
    bothEnabled?: boolean;
    recipientRestrictions?: string;
  };
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  calculatedTotalValue: number;
}

/**
 * Validates offer configuration against business and financial rules.
 * @param input The offer configuration payload
 * @param isPublishing Whether full completeness checks are required (e.g. For publishing vs drafting)
 */
export function validateOfferConfig(
  input: VoucherOfferInput,
  isPublishing = false
): ValidationResult {
  const errors: string[] = [];

  // 1. Basic Information Validation
  if (isPublishing || input.internalName !== undefined) {
    const trimmed = (input.internalName || "").trim();
    if (!trimmed) {
      errors.push("Internal offer name is required.");
    } else if (trimmed.length < 3 || trimmed.length > 100) {
      errors.push("Internal offer name must be between 3 and 100 characters.");
    }
  }

  if (isPublishing || input.customerDisplayName !== undefined) {
    const trimmed = (input.customerDisplayName || "").trim();
    if (!trimmed) {
      errors.push("Customer display name is required.");
    } else if (trimmed.length < 3 || trimmed.length > 100) {
      errors.push("Customer display name must be between 3 and 100 characters.");
    }
  }

  if (input.internalDescription && input.internalDescription.length > 1000) {
    errors.push("Internal description cannot exceed 1000 characters.");
  }
  if (input.customerDescription && input.customerDescription.length > 1000) {
    errors.push("Customer description cannot exceed 1000 characters.");
  }

  if (isPublishing || input.category !== undefined) {
    const cat = (input.category || "").trim().toLowerCase();
    if (!cat) {
      errors.push("Voucher category is required.");
    } else if (!ALLOWED_OFFER_CATEGORIES.includes(cat as any)) {
      errors.push(
        `Invalid voucher category: '${cat}'. Allowed categories: ${ALLOWED_OFFER_CATEGORIES.join(", ")}`
      );
    }
  }

  // 2. Financial & Value Invariant Validation
  const purchasePrice = input.purchasePrice ?? 0;
  const baseVoucherValue = input.baseVoucherValue ?? 0;
  const bonusValue = input.bonusValue ?? 0;

  if (purchasePrice < 0 || !Number.isInteger(purchasePrice)) {
    errors.push("Customer purchase price must be a non-negative integer in minor units.");
  }

  if (isPublishing) {
    if (baseVoucherValue <= 0 || !Number.isInteger(baseVoucherValue)) {
      errors.push("Base voucher value must be a positive integer in minor units.");
    }
  } else if (baseVoucherValue < 0 || !Number.isInteger(baseVoucherValue)) {
    errors.push("Base voucher value must be a non-negative integer in minor units.");
  }

  if (bonusValue < 0 || !Number.isInteger(bonusValue)) {
    errors.push("Promotional bonus value must be a non-negative integer in minor units.");
  }

  // Financial Invariant: totalVoucherValue = baseVoucherValue + bonusValue
  const calculatedTotalValue = Math.round(baseVoucherValue + bonusValue);

  if (isPublishing && calculatedTotalValue <= 0) {
    errors.push("Total voucher value must be greater than zero.");
  }

  if (purchasePrice > calculatedTotalValue) {
    errors.push(
      "Customer purchase price cannot exceed total voucher value."
    );
  }

  if (isPublishing || input.currency !== undefined) {
    const curr = (input.currency || "").trim().toUpperCase();
    if (!curr || curr.length !== 3) {
      errors.push("Valid 3-letter ISO currency code is required.");
    }
  }

  // 3. Redemption Configuration Validation
  if (input.redemptionConfig) {
    const rc = input.redemptionConfig;

    if (rc.minimumOrderValue !== undefined) {
      if (rc.minimumOrderValue < 0 || !Number.isInteger(rc.minimumOrderValue)) {
        errors.push("Minimum order value must be a non-negative integer in minor units.");
      }
    }

    if (rc.minimumRedemptionAmount !== undefined) {
      if (rc.minimumRedemptionAmount < 0 || !Number.isInteger(rc.minimumRedemptionAmount)) {
        errors.push("Minimum redemption amount must be a non-negative integer in minor units.");
      }
      if (calculatedTotalValue > 0 && rc.minimumRedemptionAmount > calculatedTotalValue) {
        errors.push("Minimum redemption amount cannot exceed total voucher value.");
      }
    }

    if (rc.maximumRedemptionAmountPerOrder !== undefined) {
      if (rc.maximumRedemptionAmountPerOrder <= 0 || !Number.isInteger(rc.maximumRedemptionAmountPerOrder)) {
        errors.push("Maximum redemption amount per order must be a positive integer in minor units.");
      }
      if (
        rc.minimumRedemptionAmount !== undefined &&
        rc.maximumRedemptionAmountPerOrder < rc.minimumRedemptionAmount
      ) {
        errors.push(
          "Maximum redemption amount cannot be less than minimum redemption amount."
        );
      }
    }

    if (rc.partialRedemption === false && rc.multipleRedemptions === true) {
      errors.push(
        "Invalid redemption configuration: Multiple redemptions cannot be enabled when partial redemption is disabled."
      );
    }

    if (rc.applicableSalesChannels && rc.applicableSalesChannels.length > 0) {
      for (const ch of rc.applicableSalesChannels) {
        if (!ALLOWED_SALES_CHANNELS.includes(ch as any)) {
          errors.push(`Invalid sales channel: '${ch}'.`);
        }
      }
    }

    if (
      isPublishing &&
      rc.entireStoreEligible === false &&
      (!rc.selectedCategoryIds || rc.selectedCategoryIds.length === 0) &&
      (!rc.selectedItemIds || rc.selectedItemIds.length === 0)
    ) {
      errors.push(
        "When entire store eligibility is disabled, at least one menu category or product must be selected."
      );
    }
  }

  // 4. Validity Configuration Validation
  if (input.validityConfig) {
    const vc = input.validityConfig;

    if (isPublishing && !vc.offerStartDate) {
      errors.push("Offer start date is required.");
    }

    if (vc.offerStartDate && vc.offerEndDate) {
      if (vc.offerEndDate < vc.offerStartDate) {
        errors.push("Offer end date cannot be earlier than offer start date.");
      }
    }

    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (vc.offerStartTime && !timeRegex.test(vc.offerStartTime)) {
      errors.push("Offer start time must be in HH:MM 24-hour format.");
    }
    if (vc.offerEndTime && !timeRegex.test(vc.offerEndTime)) {
      errors.push("Offer end time must be in HH:MM 24-hour format.");
    }

    if (vc.validityType === "relative") {
      if (
        isPublishing &&
        (!vc.validityDurationDays || vc.validityDurationDays <= 0 || !Number.isInteger(vc.validityDurationDays))
      ) {
        errors.push("Relative validity requires a positive integer number of validity days.");
      }
    } else if (vc.validityType === "fixed") {
      if (isPublishing && !vc.fixedExpiryDate) {
        errors.push("Fixed validity requires a fixed expiry date.");
      }
      if (vc.fixedExpiryDate && vc.offerStartDate && vc.fixedExpiryDate < vc.offerStartDate) {
        errors.push("Fixed expiry date cannot be earlier than offer start date.");
      }
    }

    if (vc.totalIssueLimit !== undefined && (vc.totalIssueLimit <= 0 || !Number.isInteger(vc.totalIssueLimit))) {
      errors.push("Total issue limit must be a positive integer.");
    }

    if (
      vc.maxPurchasesPerCustomer !== undefined &&
      (vc.maxPurchasesPerCustomer <= 0 || !Number.isInteger(vc.maxPurchasesPerCustomer))
    ) {
      errors.push("Maximum purchases per customer must be a positive integer.");
    }

    if (
      vc.maxVouchersPerOrder !== undefined &&
      (vc.maxVouchersPerOrder <= 0 || !Number.isInteger(vc.maxVouchersPerOrder))
    ) {
      errors.push("Maximum vouchers per order must be a positive integer.");
    }

    if (vc.customerEligibility && !ALLOWED_CUSTOMER_ELIGIBILITY.includes(vc.customerEligibility as any)) {
      errors.push(`Invalid customer eligibility: '${vc.customerEligibility}'.`);
    }
  }

  // 5. Gifting Configuration Validation
  if (input.giftingConfig) {
    const gc = input.giftingConfig;
    if (isPublishing && !gc.selfPurchaseEnabled && !gc.giftingEnabled) {
      errors.push("At least one purchase method (self-purchase or gifting) must be enabled.");
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    calculatedTotalValue,
  };
}

/**
 * Derives the effective real-time lifecycle status of an offer based on server time.
 * This guarantees offer availability is always evaluated against current server clock,
 * without depending exclusively on scheduled cron runs.
 */
export function getEffectiveOfferStatus(
  offer: {
    status: "draft" | "scheduled" | "active" | "paused" | "expired" | "archived";
    validityConfig?: {
      offerStartDate?: number;
      offerEndDate?: number;
    };
  },
  now = Date.now()
): "draft" | "scheduled" | "active" | "paused" | "expired" | "archived" {
  if (offer.status === "draft" || offer.status === "archived") {
    return offer.status;
  }

  const startDate = offer.validityConfig?.offerStartDate;
  const endDate = offer.validityConfig?.offerEndDate;

  // If offer has an end date and server clock has surpassed it -> expired
  if (endDate && now > endDate) {
    return "expired";
  }

  if (offer.status === "paused") {
    return "paused";
  }

  if (offer.status === "scheduled") {
    if (startDate && now >= startDate) {
      return "active";
    }
    return "scheduled";
  }

  if (offer.status === "active") {
    if (startDate && now < startDate) {
      return "scheduled";
    }
    return "active";
  }

  return offer.status;
}
