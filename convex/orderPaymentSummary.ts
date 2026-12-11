import type { QueryCtx, MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

export type EffectivePaymentStatus =
  | "Pending"
  | "Paid"
  | "Failed"
  | "Refunded"
  | "Partially Refunded";

export interface OrderPaymentSummary {
  payments: Array<any>;
  totalCredit: number;
  totalDebit: number;
  netPaid: number;
  remainingDue: number;
  refundableAmount: number;
  effectivePaymentStatus: EffectivePaymentStatus;
}

/**
 * Computes authoritative payment accounting for an order from immutable
 * `orderPayments` ledger rows.
 *
 * - Credits increase `totalCredit` (`payAmount ?? amount ?? 0`).
 * - Debits (refunds/reversals) increase `totalDebit` (`refundAmount ?? amount ?? 0`).
 * - `netPaid = totalCredit - totalDebit`
 * - `remainingDue = Math.max(0, totalAmount - netPaid)`
 */
export async function computeOrderPaymentSummary(
  ctx: QueryCtx | MutationCtx,
  order: {
    _id: Id<"orders">;
    totalAmount: number;
    paymentStatus: EffectivePaymentStatus;
  }
): Promise<OrderPaymentSummary> {
  const payments = await ctx.db
    .query("orderPayments")
    .withIndex("by_order", (q) => q.eq("orderId", order._id))
    .collect();

  let totalCredit = 0;
  let totalDebit = 0;

  for (const p of payments) {
    if (p.paymentType === "Debit") {
      totalDebit += p.refundAmount ?? p.amount ?? 0;
    } else {
      totalCredit += p.payAmount ?? p.amount ?? 0;
    }
  }

  const netPaid = totalCredit - totalDebit;
  const remainingDue =
    payments.length === 0 && order.paymentStatus === "Paid"
      ? 0
      : Math.max(0, order.totalAmount - netPaid);
  const refundableAmount = Math.max(0, totalCredit - totalDebit);

  let effectivePaymentStatus: EffectivePaymentStatus = order.paymentStatus;
  if (payments.length > 0) {
    if (netPaid >= order.totalAmount) {
      effectivePaymentStatus = "Paid";
    } else if (netPaid <= 0 && totalCredit > 0 && totalDebit >= totalCredit) {
      effectivePaymentStatus = "Refunded";
    } else if (totalDebit > 0 && netPaid > 0 && netPaid < order.totalAmount) {
      effectivePaymentStatus = "Partially Refunded";
    } else {
      effectivePaymentStatus = "Pending";
    }
  }

  return {
    payments,
    totalCredit,
    totalDebit,
    netPaid: payments.length === 0 && order.paymentStatus === "Paid" ? order.totalAmount : netPaid,
    remainingDue,
    refundableAmount,
    effectivePaymentStatus,
  };
}
