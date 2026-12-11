import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

/**
 * 15-minute automatic payment synchronization job.
 * Automatically synchronizes transactions, refunds, and settlements
 * across active connected payment gateways. Disconnected gateways are skipped.
 */
crons.interval(
  "payment-gateway-sync-15m",
  { minutes: 15 },
  (internal.paymentGateways as any).runScheduledSync
);

/**
 * 30-minute automatic voucher offer lifecycle processing job.
 * Automatically activates scheduled voucher offers reaching their sales window start time,
 * and expires active voucher offers that have passed their sales period end time.
 */
crons.interval(
  "voucher-offer-lifecycle-30m",
  { minutes: 30 },
  (internal.voucherOffers as any).processScheduledOfferLifecycle
);

/**
 * Hourly purge of expired customer "My QR" tokens.
 */
crons.interval(
  "customer-qr-token-purge-1h",
  { hours: 1 },
  (internal.customerQr as any).purgeExpiredCustomerQrTokens
);

export default crons;
