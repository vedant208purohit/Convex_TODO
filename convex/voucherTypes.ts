import { Id } from "./_generated/dataModel";

export type IssuedVoucherFilterStatus =
  | "all"
  | "active"
  | "unused"
  | "partially_redeemed"
  | "fully_redeemed"
  | "expired"
  | "blocked";

export type PaymentStatus = "successful" | "pending" | "failed" | "refunded";

export type RedemptionStatus = "completed" | "pending" | "failed" | "reversed";

export interface DateRangeFilter {
  from?: number;
  to?: number;
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Derives the effective real-time status of an issued voucher based on block status,
 * balance, and expiration timestamp.
 */
export function deriveEffectiveVoucherStatus(
  voucher: {
    status: string;
    isBlocked: boolean;
    remainingBalance: number;
    redeemedValue: number;
    expiresAt?: number;
  },
  now = Date.now()
): "blocked" | "expired" | "fully_redeemed" | "partially_redeemed" | "unused" | "active" {
  if (voucher.isBlocked) {
    return "blocked";
  }
  if (voucher.expiresAt && now > voucher.expiresAt) {
    return "expired";
  }
  if (voucher.remainingBalance <= 0) {
    return "fully_redeemed";
  }
  if (voucher.redeemedValue > 0 && voucher.remainingBalance > 0) {
    return "partially_redeemed";
  }
  if (voucher.redeemedValue === 0) {
    return "unused";
  }
  return "active";
}

/**
 * Common pagination helper for in-memory collections
 */
export function paginateArray<T>(
  items: T[],
  page = 1,
  pageSize = 20
): PaginatedResult<T> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(1, pageSize));
  const total = items.length;
  const totalPages = Math.ceil(total / safePageSize);
  const offset = (safePage - 1) * safePageSize;
  const paginated = items.slice(offset, offset + safePageSize);

  return {
    items: paginated,
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
  };
}
