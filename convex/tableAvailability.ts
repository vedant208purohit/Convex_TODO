import type { QueryCtx, MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

export const TABLE_UNAVAILABLE_CODE = "TABLE_UNAVAILABLE" as const;
export const TABLE_UNAVAILABLE_MESSAGE =
  "This table is currently occupied. Please wait until it becomes available to place your order.";

const DEFAULT_RESERVATION_WINDOW_MS = 60 * 60 * 1000; // +/- 1 hour
const ARRIVED_GRACE_WINDOW_MS = 4 * 60 * 60 * 1000;

const INACTIVE_QUEUE_STATUSES = new Set([
  "completed",
  "rejected",
  "close",
  "cancelled_by_user",
  "cancelled_by_admin",
]);

export type OccupancySource =
  | "captain_direct"
  | "cashier_direct"
  | "waitlist_seated"
  | "reservation_checked_in"
  | "pos_user_customer";

export type TableAvailabilityStatus = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "ERROR";

export type TableUnavailableReason =
  | "TABLE_NOT_FOUND"
  | "TABLE_BLOCKED"
  | "ACTIVE_ORDER"
  | "SEATED_QUEUE"
  | "ACTIVE_RESERVATION";

export interface TableAvailabilityResult {
  available: boolean;
  canOrderDineIn: boolean;
  status: TableAvailabilityStatus;
  occupancySource?: OccupancySource;
  reason?: TableUnavailableReason;
  errorCode?: typeof TABLE_UNAVAILABLE_CODE;
  message?: string;
  activeOrderId?: string;
  activeQueueId?: string;
  diningSessionId?: string;
}

export function isStaffCreatedOrder(order: {
  orderSource?: string;
  waiterUserId?: string;
  cashierUserId?: string;
}): boolean {
  if (order.waiterUserId || order.cashierUserId) return true;
  const src = (order.orderSource || "").trim().toLowerCase();
  if (!src) return true;
  return (
    src.includes("captain") ||
    src.includes("cashier") ||
    src.includes("waiter") ||
    src.includes("pos")
  );
}

export function inferStaffOccupancySource(order: {
  orderSource?: string;
  waiterUserId?: string;
  cashierUserId?: string;
}): OccupancySource {
  const src = (order.orderSource || "").trim().toLowerCase();
  if (src.includes("cashier") || (order.cashierUserId && !order.waiterUserId)) {
    return "cashier_direct";
  }
  if (src.includes("captain") || src.includes("waiter") || order.waiterUserId) {
    return "captain_direct";
  }
  return isStaffCreatedOrder(order) ? "captain_direct" : "pos_user_customer";
}

/**
 * Authoritative source-aware check for table physical occupancy (`status`) and
 * POS-user QR dine-in ordering permission (`canOrderDineIn` / `available`).
 *
 * Rules:
 * - `captain_direct` / `cashier_direct` / `isBlock`: BLOCK POS-user ordering.
 * - `waitlist_seated` / `reservation_checked_in`: ALLOW POS-user ordering attached
 *   to the active `diningSessionId` (until settled & released).
 * - `future_reservation` (not yet checked in, within window): BLOCK POS-user ordering (`RESERVED`).
 * - `pos_user_customer`: BLOCK while unpaid (`Pending`/`Failed`), ALLOW repeat orders once `Paid`.
 */
export async function checkTableAvailability(
  ctx: QueryCtx | MutationCtx,
  params: {
    organizationId?: Id<"organizations">;
    tableId: Id<"organizationTables">;
    now?: number;
    excludeQueueId?: Id<"organizationQueues">;
  }
): Promise<TableAvailabilityResult> {
  const now = params.now ?? Date.now();
  const table = await ctx.db.get(params.tableId);

  if (!table || table.deletedAt !== undefined) {
    return {
      available: false,
      canOrderDineIn: false,
      status: "ERROR",
      reason: "TABLE_NOT_FOUND",
      errorCode: TABLE_UNAVAILABLE_CODE,
      message: TABLE_UNAVAILABLE_MESSAGE,
    };
  }

  if (table.layoutId) {
    const layout = await ctx.db.get(table.layoutId);
    if (!layout || layout.deletedAt !== undefined) {
      return {
        available: false,
        canOrderDineIn: false,
        status: "ERROR",
        reason: "TABLE_NOT_FOUND",
        errorCode: TABLE_UNAVAILABLE_CODE,
        message: TABLE_UNAVAILABLE_MESSAGE,
      };
    }
  }

  // 1. Manual Captain/Cashier block/hold (always blocks POS-user)
  if (table.isBlock) {
    return {
      available: false,
      canOrderDineIn: false,
      status: "RESERVED",
      occupancySource: table.occupancySource ?? "cashier_direct",
      reason: "TABLE_BLOCKED",
      errorCode: TABLE_UNAVAILABLE_CODE,
      message: TABLE_UNAVAILABLE_MESSAGE,
    };
  }

  // 2. Active waitlist-seated or reservation-checked-in dining session
  if (table.currentQueueId && table.currentQueueId !== params.excludeQueueId) {
    const seatedQueue = await ctx.db.get(table.currentQueueId);
    if (
      seatedQueue &&
      seatedQueue.deletedAt === undefined &&
      !["rejected", "cancelled_by_user", "cancelled_by_admin"].includes(seatedQueue.queueStatus)
    ) {
      const derivedSource: OccupancySource =
        table.occupancySource === "reservation_checked_in" ||
        seatedQueue.queueType === "reservation" ||
        seatedQueue.queueType === "reservation_off"
          ? "reservation_checked_in"
          : "waitlist_seated";

      const diningSessionId =
        table.activeDiningSessionId || seatedQueue.diningSessionId || `session_${seatedQueue._id}`;

      return {
        available: true,
        canOrderDineIn: true,
        status: "OCCUPIED",
        occupancySource: derivedSource,
        reason: "SEATED_QUEUE",
        activeQueueId: seatedQueue._id,
        activeOrderId: table.currentOrderId,
        diningSessionId,
      };
    }
  }

  // 3. Active order referenced by table.currentOrderId (direct Captain/Cashier or POS-user customer)
  if (table.currentOrderId) {
    const normOrderId = ctx.db.normalizeId("orders", table.currentOrderId);
    if (normOrderId) {
      const currentOrder = await ctx.db.get(normOrderId);
      if (
        currentOrder &&
        !currentOrder.isCompleted &&
        !currentOrder.isRejected &&
        (!params.organizationId || currentOrder.organizationId === params.organizationId)
      ) {
        const orderSourceType: OccupancySource =
          table.occupancySource === "captain_direct" || table.occupancySource === "cashier_direct"
            ? table.occupancySource
            : inferStaffOccupancySource(currentOrder);

        const isPaidCustomerOrder =
          !isStaffCreatedOrder(currentOrder) && currentOrder.paymentStatus === "Paid";

        if (!isPaidCustomerOrder) {
          return {
            available: false,
            canOrderDineIn: false,
            status: "OCCUPIED",
            occupancySource: orderSourceType,
            reason: "ACTIVE_ORDER",
            errorCode: TABLE_UNAVAILABLE_CODE,
            message: TABLE_UNAVAILABLE_MESSAGE,
            activeOrderId: currentOrder._id,
            diningSessionId: table.activeDiningSessionId || currentOrder.diningSessionId,
          };
        }
      }
    }
  }

  // 4. Active reservation within its applicable window (before check-in: blocks unrelated orders)
  const tableQueues = await ctx.db
    .query("organizationQueues")
    .withIndex("by_table", (q) => q.eq("tableId", table._id))
    .collect();

  const todayStr = new Date(now).toISOString().slice(0, 10);

  for (const q of tableQueues) {
    if (q._id === params.excludeQueueId) continue;
    if (q.deletedAt !== undefined) continue;
    if (INACTIVE_QUEUE_STATUSES.has(q.queueStatus)) continue;

    if (typeof q.reservationTime === "number") {
      const durationMs =
        typeof q.reservationDurationMinutes === "number" && q.reservationDurationMinutes > 0
          ? q.reservationDurationMinutes * 60 * 1000
          : DEFAULT_RESERVATION_WINDOW_MS;
      const startWindow = q.reservationTime - DEFAULT_RESERVATION_WINDOW_MS;
      const endWindow =
        q.queueStatus === "arrived"
          ? q.reservationTime + ARRIVED_GRACE_WINDOW_MS
          : q.reservationTime + durationMs;

      if (now >= startWindow && now <= endWindow) {
        return {
          available: false,
          canOrderDineIn: false,
          status: "RESERVED",
          reason: "ACTIVE_RESERVATION",
          errorCode: TABLE_UNAVAILABLE_CODE,
          message: TABLE_UNAVAILABLE_MESSAGE,
          activeQueueId: q._id,
        };
      }
    } else if (q.reservationDate) {
      if (q.reservationDate === todayStr) {
        return {
          available: false,
          canOrderDineIn: false,
          status: "RESERVED",
          reason: "ACTIVE_RESERVATION",
          errorCode: TABLE_UNAVAILABLE_CODE,
          message: TABLE_UNAVAILABLE_MESSAGE,
          activeQueueId: q._id,
        };
      }
    } else if (q.queueStatus === "arrived" || q.queueStatus === "booked" || q.queueStatus === "pending") {
      if (now - q.createdAt <= ARRIVED_GRACE_WINDOW_MS) {
        return {
          available: false,
          canOrderDineIn: false,
          status: "RESERVED",
          reason: "ACTIVE_RESERVATION",
          errorCode: TABLE_UNAVAILABLE_CODE,
          message: TABLE_UNAVAILABLE_MESSAGE,
          activeQueueId: q._id,
        };
      }
    }
  }

  return { available: true, canOrderDineIn: true, status: "AVAILABLE" };
}
