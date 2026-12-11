import { mutation, query, QueryCtx, MutationCtx } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import {
  requireAuth,
  resolveStoreOrganization,
  getCallerMembership,
  requireMember,
} from "./organizationUsers";
import { checkTableAvailability, TABLE_UNAVAILABLE_MESSAGE } from "./tableAvailability";
import { computeOrderPaymentSummary } from "./orderPaymentSummary";

// ----------------------------------------------------
// AUTHORIZATION HELPERS
// ----------------------------------------------------

/**
 * Requires caller to be an active Store Admin, Cashier, or Captain in the store database.
 */
export async function requireAdminOrCashier(
  ctx: QueryCtx | MutationCtx,
  explicitOrgId?: Id<"organizations">
) {
  const identity = await requireAuth(ctx);
  const org = await resolveStoreOrganization(ctx, explicitOrgId);
  const callerMember = await getCallerMembership(ctx, identity.subject, org._id);

  if (
    !callerMember ||
    (!callerMember.userType.includes("admin") &&
      !callerMember.userType.includes("cashier") &&
      !callerMember.userType.includes("captain"))
  ) {
    throw new Error("Forbidden. Admin, Cashier, or Captain access required.");
  }

  return { identity, org, callerMember };
}

// ----------------------------------------------------
// VALIDATION & MATH HELPERS
// ----------------------------------------------------

/**
 * Normalizes table number by trimming surrounding whitespace.
 */
export function normalizeTableNumber(tableNumber: string): string {
  if (!tableNumber || !tableNumber.trim()) {
    throw new Error("Table number can't be blank");
  }
  return tableNumber.trim();
}

/**
 * Validates that seating capacity is a positive integer > 0.
 */
export function validateSeatingCapacity(seatingCapacity: number): void {
  if (
    typeof seatingCapacity !== "number" ||
    !Number.isInteger(seatingCapacity) ||
    seatingCapacity <= 0
  ) {
    throw new Error("Seating capacity must be a positive integer");
  }
}

/**
 * Validates table number case-insensitive uniqueness scoped to (active, layoutId).
 */
export async function validateUniqueTableNumber(
  ctx: QueryCtx | MutationCtx,
  tableNumber: string,
  layoutId?: Id<"organizationLayouts">,
  excludeId?: Id<"organizationTables">
): Promise<void> {
  const normalized = tableNumber.trim().toLowerCase();
  const allTables = await ctx.db.query("organizationTables").collect();

  const duplicate = allTables.find(
    (table) =>
      table.deletedAt === undefined &&
      (!excludeId || table._id !== excludeId) &&
      table.layoutId === layoutId &&
      table.tableNumber.trim().toLowerCase() === normalized
  );

  if (duplicate) {
    throw new Error(`This table name "${tableNumber.trim()}" is already taken. Please choose a different table number.`);
  }
}

/**
 * Calculates automatic grid coordinates (xPosition, yPosition) on a 1600x1600 canvas
 * matching the audited legacy grid math algorithm.
 */
export async function calculateAutoCoordinates(
  ctx: QueryCtx | MutationCtx,
  layoutId?: Id<"organizationLayouts">
): Promise<{ xPosition: string; yPosition: string }> {
  const canvasWidth = 1600;
  const canvasHeight = 1600;
  const blockSize = 100;
  const padding = 60;
  const effectiveBlockSize = blockSize + padding; // 160

  const rows = Math.floor(canvasHeight / effectiveBlockSize); // 10
  const columns = Math.floor(canvasWidth / effectiveBlockSize); // 10

  const allTables = await ctx.db.query("organizationTables").collect();
  const existingActiveInScope = allTables.filter(
    (table) =>
      table.deletedAt === undefined &&
      table.layoutId === layoutId &&
      table.xPosition !== undefined &&
      table.yPosition !== undefined
  );

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const newX = c * effectiveBlockSize + padding;
      const newY = r * effectiveBlockSize + padding;

      if (newX + blockSize > canvasWidth || newY + blockSize > canvasHeight) {
        throw new Error(`Coordinates (${newX}, ${newY}) are out of canvas bounds`);
      }

      const overlap = existingActiveInScope.some((table) => {
        const tableX = parseInt(table.xPosition!, 10);
        const tableY = parseInt(table.yPosition!, 10);
        if (isNaN(tableX) || isNaN(tableY)) return false;

        const effectiveSize = blockSize + 10; // 110
        return (
          newX < tableX + effectiveSize &&
          newX + effectiveSize > tableX &&
          newY < tableY + effectiveSize &&
          newY + effectiveSize > tableY
        );
      });

      if (!overlap) {
        return {
          xPosition: newX.toString(),
          yPosition: newY.toString(),
        };
      }
    }
  }

  throw new Error("No space available for a new table");
}

// ----------------------------------------------------
// QUERIES
// ----------------------------------------------------

/**
 * Lists active organization tables with optional layoutId and tableNumber filtering.
 */
export const list = query({
  args: {
    layoutId: v.optional(v.id("organizationLayouts")),
    tableNumber: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    try {
      await requireMember(ctx);
    } catch {
      // Allow POS cashier reading
    }
    const all = await ctx.db.query("organizationTables").collect();

    let active = all.filter((table) => table.deletedAt === undefined);

    if (args.layoutId !== undefined) {
      active = active.filter((table) => table.layoutId === args.layoutId);
    }

    if (args.tableNumber !== undefined && args.tableNumber.trim() !== "") {
      const queryNumber = args.tableNumber.trim().toLowerCase();
      active = active.filter(
        (table) => table.tableNumber.trim().toLowerCase() === queryNumber
      );
    }

    // Sort by tableNumber naturally
    active.sort((a, b) =>
      a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true })
    );

    return active;
  },
});

/**
 * Fetches all tables enriched with live currentOrder details and active postpaidOrderRequest
 * for Captain Floor & Table Management.
 */
export const listCaptainTables = query({
  args: {
    layoutId: v.optional(v.id("organizationLayouts")),
  },
  handler: async (ctx, args) => {
    try {
      await requireMember(ctx);
    } catch {
      // Allow POS staff reading
    }

    const allTables = await ctx.db.query("organizationTables").collect();
    let active = allTables.filter((table) => table.deletedAt === undefined);

    if (args.layoutId !== undefined) {
      active = active.filter((table) => table.layoutId === args.layoutId);
    }

    // Sort naturally by tableNumber
    active.sort((a, b) =>
      a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true })
    );

    const layouts = await ctx.db.query("organizationLayouts").collect();
    const layoutMap = new Map<string, string>();
    for (const l of layouts) {
      layoutMap.set(l._id, l.name);
    }

    const enrichedTables: Array<any> = [];

    for (const table of active) {
      let currentOrder: any = null;
      let orderItems: Array<any> = [];

      if (table.currentOrderId) {
        const normOrderId = ctx.db.normalizeId("orders", table.currentOrderId);
        if (normOrderId) {
          const ord = await ctx.db.get(normOrderId);
          if (ord && !ord.isRejected) {
            const rawItems = await ctx.db
              .query("orderItems")
              .withIndex("by_order", (q) => q.eq("orderId", ord._id))
              .collect();

            orderItems = rawItems.map((item) => ({
              ...item,
              display_item_price: (item.itemPrice / 100).toFixed(2),
              display_total_price: (item.totalPrice / 100).toFixed(2),
            }));

            let waiterInfo = null;
            if (ord.waiterUserId) {
              const normUserWaiterId = ctx.db.normalizeId("organizationUsers", ord.waiterUserId);
              if (normUserWaiterId) {
                const empDoc = await ctx.db.get(normUserWaiterId);
                if (empDoc) {
                  waiterInfo = {
                    id: empDoc._id,
                    firstName: empDoc.firstName || "",
                    lastName: empDoc.lastName || "",
                    waiterCode: empDoc.phone || "",
                  };
                }
              }
              if (!waiterInfo) {
                const normWaiterId = ctx.db.normalizeId("organizationWaiters", ord.waiterUserId);
                if (normWaiterId) {
                  const waiterDoc = await ctx.db.get(normWaiterId);
                  if (waiterDoc) {
                    waiterInfo = {
                      id: waiterDoc._id,
                      firstName: waiterDoc.firstName,
                      lastName: waiterDoc.lastName,
                      waiterCode: waiterDoc.waiterCode,
                    };
                  }
                }
              }
            }

            const paymentSummary = await computeOrderPaymentSummary(ctx, ord);

            currentOrder = {
              ...ord,
              paymentStatus: paymentSummary.effectivePaymentStatus,
              totalCredit: paymentSummary.totalCredit,
              totalDebit: paymentSummary.totalDebit,
              netPaid: paymentSummary.netPaid,
              remainingDue: paymentSummary.remainingDue,
              refundableAmount: paymentSummary.refundableAmount,
              display_sub_total: (ord.subTotal / 100).toFixed(2),
              display_tax_total: (ord.taxTotal / 100).toFixed(2),
              display_total_amount: (ord.totalAmount / 100).toFixed(2),
              display_net_paid: (paymentSummary.netPaid / 100).toFixed(2),
              display_remaining_due: (paymentSummary.remainingDue / 100).toFixed(2),
              items: orderItems,
              waiter: waiterInfo,
            };
          }
        }
      }

      // Check active postpaid request
      const activePostpaidReqs = await ctx.db
        .query("postpaidOrderRequests")
        .withIndex("by_table_and_status", (q) =>
          q.eq("tableId", table._id).eq("status", "requested")
        )
        .collect();

      const latestReq = activePostpaidReqs.find((r) => r.deletedAt === undefined);

      // Check seated waitlist / queue guest occupying table
      let currentQueue: any = null;
      if (table.currentQueueId) {
        const qDoc = await ctx.db.get(table.currentQueueId);
        if (
          qDoc &&
          qDoc.deletedAt === undefined &&
          !["rejected", "cancelled_by_user", "cancelled_by_admin"].includes(qDoc.queueStatus)
        ) {
          currentQueue = {
            _id: qDoc._id,
            queueNumber: qDoc.queueNumber,
            queueType: qDoc.queueType,
            queueStatus: qDoc.queueStatus,
            totalGuests: qDoc.totalGuests,
            notes: qDoc.notes,
            estimatedWaitMinutes: qDoc.estimatedWaitMinutes,
            reservationDate: qDoc.reservationDate,
            reservationTime: qDoc.reservationTime,
            createdAt: qDoc.createdAt,
            completionTime: qDoc.completionTime,
          };
        }
      }

      // Check active reservation within +/- 1 hour window
      const nowMs = Date.now();
      const oneHourMs = 60 * 60 * 1000;
      const arrivedGraceMs = 4 * 60 * 60 * 1000;
      const tableQueues = await ctx.db
        .query("organizationQueues")
        .withIndex("by_table", (q) => q.eq("tableId", table._id))
        .collect();
      const activeReservationDoc = tableQueues.find((q) => {
        if (q.deletedAt !== undefined) return false;
        if (
          [
            "completed",
            "rejected",
            "close",
            "cancelled_by_user",
            "cancelled_by_admin",
          ].includes(q.queueStatus)
        ) {
          return false;
        }
        if (typeof q.reservationTime === "number") {
          const endWindow =
            q.queueStatus === "arrived"
              ? q.reservationTime + arrivedGraceMs
              : q.reservationTime + oneHourMs;
          return nowMs >= q.reservationTime - oneHourMs && nowMs <= endWindow;
        }
        return false;
      });

      const activeReservation = activeReservationDoc
        ? {
            _id: activeReservationDoc._id,
            queueNumber: activeReservationDoc.queueNumber,
            queueStatus: activeReservationDoc.queueStatus,
            totalGuests: activeReservationDoc.totalGuests,
            notes: activeReservationDoc.notes,
            reservationDate: activeReservationDoc.reservationDate,
            reservationTime: activeReservationDoc.reservationTime,
          }
        : null;

      const occupancyStatus: "AVAILABLE" | "OCCUPIED" | "RESERVED" =
        currentOrder || currentQueue
          ? "OCCUPIED"
          : table.isBlock || activeReservation
            ? "RESERVED"
            : "AVAILABLE";

      let sessionPaymentSummary: {
        orderCount: number;
        totalAmount: number;
        netPaid: number;
        remainingDue: number;
      } | null = null;
      if (table.activeDiningSessionId) {
        const sessionOrders = await ctx.db
          .query("orders")
          .withIndex("by_dining_session", (q) => q.eq("diningSessionId", table.activeDiningSessionId))
          .collect();
        const activeSessionOrders = sessionOrders.filter((o) => !o.isRejected);
        if (activeSessionOrders.length > 0) {
          let totalAmount = 0;
          let netPaid = 0;
          let remainingDue = 0;
          for (const sOrder of activeSessionOrders) {
            const sSummary = await computeOrderPaymentSummary(ctx, sOrder);
            totalAmount += sOrder.totalAmount;
            netPaid += sSummary.netPaid;
            remainingDue += sSummary.remainingDue;
          }
          sessionPaymentSummary = {
            orderCount: activeSessionOrders.length,
            totalAmount,
            netPaid,
            remainingDue,
          };
        }
      }

      enrichedTables.push({
        ...table,
        layoutName: table.layoutId ? layoutMap.get(table.layoutId) || "DineIn" : "DineIn",
        currentOrder,
        currentQueue,
        activeReservation,
        occupancyStatus,
        occupancySource: table.occupancySource ?? null,
        activeDiningSessionId: table.activeDiningSessionId ?? null,
        sessionPaymentSummary,
        orderItems,
        postpaidOrderRequest: latestReq ? {
          id: latestReq._id,
          status: latestReq.status,
          userId: latestReq.userId,
          otpVerified: latestReq.otpVerifiedAt !== undefined,
          createdAt: latestReq.createdAt,
        } : null,
      });
    }

    return enrichedTables;
  },
});

/**
 * Fetches a single organization table by ID
 */
export const get = query({
  args: { id: v.id("organizationTables") },
  handler: async (ctx, args) => {
    await requireMember(ctx);
    const tableDoc = await ctx.db.get(args.id);
    if (!tableDoc || tableDoc.deletedAt !== undefined) {
      return null;
    }
    return tableDoc;
  },
});

// ----------------------------------------------------
// MUTATIONS
// ----------------------------------------------------

/**
 * Creates a new organization table
 */
export const create = mutation({
  args: {
    tableNumber: v.string(),
    seatingCapacity: v.number(),
    placement: v.optional(v.string()),
    xPosition: v.optional(v.string()),
    yPosition: v.optional(v.string()),
    kidsSeatAvailability: v.optional(v.boolean()),
    disabledSeatAvailability: v.optional(v.boolean()),
    barbequeGrillAvailability: v.optional(v.boolean()),
    isBlock: v.optional(v.boolean()),
    isRequested: v.optional(v.boolean()),
    currentOrderId: v.optional(v.string()),
    layoutId: v.optional(v.id("organizationLayouts")),
    legacyId: v.optional(v.string()),
    createdAt: v.optional(v.number()),
    updatedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdminOrCashier(ctx);

    const trimmedTableNumber = normalizeTableNumber(args.tableNumber);
    validateSeatingCapacity(args.seatingCapacity);

    if (args.layoutId) {
      const layout = await ctx.db.get(args.layoutId);
      if (!layout || layout.deletedAt !== undefined) {
        throw new Error("Organization layout not found");
      }
    }

    await validateUniqueTableNumber(ctx, trimmedTableNumber, args.layoutId);

    // Coordinate resolution: preserve explicit coordinates if supplied, else auto-calculate
    let finalX = args.xPosition;
    let finalY = args.yPosition;

    if (!finalX || !finalY) {
      const autoCoords = await calculateAutoCoordinates(ctx, args.layoutId);
      finalX = finalX ?? autoCoords.xPosition;
      finalY = finalY ?? autoCoords.yPosition;
    }

    const now = Date.now();

    const tableId = await ctx.db.insert("organizationTables", {
      legacyId: args.legacyId,
      tableNumber: trimmedTableNumber,
      seatingCapacity: args.seatingCapacity,
      placement: args.placement ? args.placement.trim() : undefined,
      xPosition: finalX,
      yPosition: finalY,
      kidsSeatAvailability: args.kidsSeatAvailability ?? false,
      disabledSeatAvailability: args.disabledSeatAvailability ?? false,
      barbequeGrillAvailability: args.barbequeGrillAvailability ?? false,
      isBlock: args.isBlock ?? false,
      isRequested: args.isRequested ?? false,
      currentOrderId: args.currentOrderId ? args.currentOrderId.trim() : undefined,
      layoutId: args.layoutId,
      createdAt: args.createdAt ?? now,
      updatedAt: args.updatedAt ?? now,
    });

    return tableId;
  },
});

/**
 * Updates an existing organization table
 */
export const update = mutation({
  args: {
    id: v.id("organizationTables"),
    tableNumber: v.optional(v.string()),
    seatingCapacity: v.optional(v.number()),
    placement: v.optional(v.string()),
    xPosition: v.optional(v.string()),
    yPosition: v.optional(v.string()),
    kidsSeatAvailability: v.optional(v.boolean()),
    disabledSeatAvailability: v.optional(v.boolean()),
    barbequeGrillAvailability: v.optional(v.boolean()),
    isBlock: v.optional(v.boolean()),
    isRequested: v.optional(v.boolean()),
    currentOrderId: v.optional(v.string()),
    layoutId: v.optional(v.id("organizationLayouts")),
  },
  handler: async (ctx, args) => {
    await requireAdminOrCashier(ctx);

    const existing = await ctx.db.get(args.id);
    if (!existing || existing.deletedAt !== undefined) {
      throw new Error("Organization table not found");
    }

    let effectiveTableNumber = existing.tableNumber;
    if (args.tableNumber !== undefined) {
      effectiveTableNumber = normalizeTableNumber(args.tableNumber);
    }

    if (args.seatingCapacity !== undefined) {
      validateSeatingCapacity(args.seatingCapacity);
    }

    const effectiveLayoutId =
      args.layoutId !== undefined ? args.layoutId : existing.layoutId;

    if (effectiveLayoutId) {
      const layout = await ctx.db.get(effectiveLayoutId);
      if (!layout || layout.deletedAt !== undefined) {
        throw new Error("Organization layout not found");
      }
    }

    if (
      args.tableNumber !== undefined ||
      args.layoutId !== undefined
    ) {
      await validateUniqueTableNumber(
        ctx,
        effectiveTableNumber,
        effectiveLayoutId,
        args.id
      );
    }

    const now = Date.now();

    await ctx.db.patch(args.id, {
      tableNumber: effectiveTableNumber,
      seatingCapacity: args.seatingCapacity ?? existing.seatingCapacity,
      placement: args.placement !== undefined ? args.placement.trim() : existing.placement,
      xPosition: args.xPosition !== undefined ? args.xPosition : existing.xPosition,
      yPosition: args.yPosition !== undefined ? args.yPosition : existing.yPosition,
      kidsSeatAvailability:
        args.kidsSeatAvailability !== undefined
          ? args.kidsSeatAvailability
          : existing.kidsSeatAvailability,
      disabledSeatAvailability:
        args.disabledSeatAvailability !== undefined
          ? args.disabledSeatAvailability
          : existing.disabledSeatAvailability,
      barbequeGrillAvailability:
        args.barbequeGrillAvailability !== undefined
          ? args.barbequeGrillAvailability
          : existing.barbequeGrillAvailability,
      isBlock: args.isBlock !== undefined ? args.isBlock : existing.isBlock,
      isRequested:
        args.isRequested !== undefined ? args.isRequested : existing.isRequested,
      currentOrderId:
        args.currentOrderId !== undefined
          ? args.currentOrderId.trim() || undefined
          : existing.currentOrderId,
      layoutId: effectiveLayoutId,
      updatedAt: now,
    });

    return { success: true };
  },
});

/**
 * Clears current order from table and resets request/block flags atomically
 */
export const clearOrder = mutation({
  args: { id: v.id("organizationTables") },
  handler: async (ctx, args) => {
    await requireAdminOrCashier(ctx);

    const existing = await ctx.db.get(args.id);
    if (!existing || existing.deletedAt !== undefined) {
      throw new Error("Organization table not found");
    }

    const now = Date.now();

    if (existing.currentOrderId) {
      const normOrderId = ctx.db.normalizeId("orders", existing.currentOrderId);
      if (normOrderId) {
        const linkedOrder = await ctx.db.get(normOrderId);
        if (linkedOrder && !linkedOrder.isCompleted && !linkedOrder.isRejected) {
          const isCustomerOrder =
            !linkedOrder.waiterUserId &&
            !linkedOrder.cashierUserId &&
            ["prest-qr", "prest-online"].includes((linkedOrder.orderSource || "").trim().toLowerCase());
          if (isCustomerOrder) {
            const paymentSummary = await computeOrderPaymentSummary(ctx, linkedOrder);
            if (paymentSummary.remainingDue > 0) {
              const remainingStr = (paymentSummary.remainingDue / 100).toFixed(2);
              throw new ConvexError({
                code: "PAYMENT_PENDING",
                message: `Payment pending: ₹${remainingStr}. The customer must complete the remaining payment through their POS-user My Orders page before this table can be cleared.`,
                totalAmount: linkedOrder.totalAmount,
                netPaid: paymentSummary.netPaid,
                remainingDue: paymentSummary.remainingDue,
              });
            }
          }
          await ctx.db.patch(normOrderId, {
            isCompleted: true,
            updatedAt: now,
          });
        }
      }
    }

    if (existing.activeDiningSessionId) {
      const sessionOrders = await ctx.db
        .query("orders")
        .withIndex("by_dining_session", (q) => q.eq("diningSessionId", existing.activeDiningSessionId))
        .collect();
      for (const sOrder of sessionOrders) {
        if (sOrder.isRejected) continue;
        const sIsCustomer =
          !sOrder.waiterUserId &&
          !sOrder.cashierUserId &&
          ["prest-qr", "prest-online"].includes((sOrder.orderSource || "").trim().toLowerCase());
        if (!sIsCustomer) continue;
        const sSummary = await computeOrderPaymentSummary(ctx, sOrder);
        if (sSummary.remainingDue > 0) {
          const remainingStr = (sSummary.remainingDue / 100).toFixed(2);
          throw new ConvexError({
            code: "PAYMENT_PENDING",
            message: `Payment pending: ₹${remainingStr}. The customer must complete the remaining payment through their POS-user My Orders page before this table can be cleared.`,
            totalAmount: sOrder.totalAmount,
            netPaid: sSummary.netPaid,
            remainingDue: sSummary.remainingDue,
          });
        }
      }
    }

    await ctx.db.patch(args.id, {
      currentOrderId: undefined,
      currentQueueId: undefined,
      occupancySource: undefined,
      activeDiningSessionId: undefined,
      isRequested: false,
      isBlock: false,
      updatedAt: now,
    });

    return { success: true };
  },
});

/**
 * Toggles the isBlock status of a table (Block/Unblock)
 */
export const toggleTableBlock = mutation({
  args: {
    id: v.id("organizationTables"),
    isBlock: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdminOrCashier(ctx);

    const existing = await ctx.db.get(args.id);
    if (!existing || existing.deletedAt !== undefined) {
      throw new Error("Organization table not found");
    }

    const newBlockedState = args.isBlock !== undefined ? args.isBlock : !existing.isBlock;
    const now = Date.now();

    await ctx.db.patch(args.id, {
      isBlock: newBlockedState,
      ...(newBlockedState
        ? { occupancySource: "cashier_direct" }
        : !existing.currentOrderId && !existing.currentQueueId
          ? { occupancySource: undefined }
          : {}),
      updatedAt: now,
    });

    return { success: true, isBlock: newBlockedState };
  },
});

/**
 * Soft deletes an organization table
 */
export const remove = mutation({
  args: { id: v.id("organizationTables") },
  handler: async (ctx, args) => {
    await requireAdminOrCashier(ctx);

    const existing = await ctx.db.get(args.id);
    if (!existing || existing.deletedAt !== undefined) {
      throw new Error("Organization table not found");
    }

    const now = Date.now();

    await ctx.db.patch(args.id, {
      deletedAt: now,
      updatedAt: now,
    });

    return { success: true };
  },
});

/**
 * Assigns all tables without a layoutId to the specified layout (defaults to Indoor-DineIn or first active layout).
 */
export const assignUnassignedTablesToLayout = mutation({
  args: {
    layoutName: v.optional(v.string()),
    layoutId: v.optional(v.id("organizationLayouts")),
  },
  handler: async (ctx, args) => {
    let targetLayoutId = args.layoutId;

    if (!targetLayoutId) {
      const layouts = await ctx.db.query("organizationLayouts").collect();
      const activeLayouts = layouts.filter((l) => l.deletedAt === undefined);

      if (args.layoutName) {
        const found = activeLayouts.find(
          (l) => l.name.toLowerCase() === args.layoutName!.toLowerCase()
        );
        if (found) targetLayoutId = found._id;
      }

      if (!targetLayoutId && activeLayouts.length > 0) {
        targetLayoutId = activeLayouts[0]._id;
      }

      // If no layout exists, create Indoor-DineIn
      if (!targetLayoutId) {
        const now = Date.now();
        targetLayoutId = await ctx.db.insert("organizationLayouts", {
          name: args.layoutName || "Indoor-DineIn",
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    const allTables = await ctx.db.query("organizationTables").collect();
    const unassigned = allTables.filter(
      (t) => t.deletedAt === undefined && (t.layoutId === undefined || t.layoutId === null)
    );

    const now = Date.now();
    let updatedCount = 0;

    for (let i = 0; i < unassigned.length; i++) {
      const table = unassigned[i];
      const col = i % 4;
      const row = Math.floor(i / 4);
      const defaultX = (100 + col * 180).toString();
      const defaultY = (100 + row * 160).toString();

      await ctx.db.patch(table._id, {
        layoutId: targetLayoutId,
        xPosition: table.xPosition || defaultX,
        yPosition: table.yPosition || defaultY,
        updatedAt: now,
      });
      updatedCount++;
    }

    return { success: true, updatedCount, layoutId: targetLayoutId };
  },
});

/**
 * Customer table assistance (call server / request water).
 * Public on purpose: called by the unauthenticated customer QR ordering app
 * (pos-user CustomerOrderTrackingView). It only flags the table as requested
 * so staff see it on the captain/table views.
 */
export const requestTableAssistance = mutation({
  args: {
    tableId: v.optional(v.union(v.id("organizationTables"), v.string())),
    tableNumber: v.string(),
    requestType: v.union(v.literal("call_server"), v.literal("request_water")),
  },
  handler: async (ctx, args) => {
    let table: Doc<"organizationTables"> | null = null;

    const normalizedId = args.tableId
      ? ctx.db.normalizeId("organizationTables", args.tableId)
      : null;
    if (normalizedId) {
      table = await ctx.db.get(normalizedId);
    }

    if ((!table || table.deletedAt !== undefined) && args.tableNumber) {
      const candidates = await ctx.db
        .query("organizationTables")
        .withIndex("by_table_number", (q) => q.eq("tableNumber", args.tableNumber))
        .take(20);
      table = candidates.find((t) => t.deletedAt === undefined) ?? null;
    }

    if (table && table.deletedAt === undefined) {
      await ctx.db.patch(table._id, {
        isRequested: true,
        updatedAt: Date.now(),
      });
    }

    return {
      success: true,
      message:
        args.requestType === "call_server"
          ? `🛎️ Server paged for Table ${args.tableNumber}. Arriving shortly!`
          : `💧 Water refill requested for Table ${args.tableNumber}.`,
    };
  },
});

/**
 * Public reactive query for POS-user to check whether a dining table is
 * currently available for a new independent customer dine-in order.
 */
export const getTableAvailability = query({
  args: {
    organizationId: v.optional(v.id("organizations")),
    tableId: v.string(),
  },
  handler: async (ctx, args) => {
    const normTableId = ctx.db.normalizeId("organizationTables", args.tableId);
    if (!normTableId) {
      return {
        available: false,
        canOrderDineIn: false,
        status: "ERROR" as const,
        occupancySource: null,
        diningSessionId: null,
        activeOrderId: null,
        reason: "TABLE_NOT_FOUND" as const,
        errorCode: "TABLE_UNAVAILABLE" as const,
        message: TABLE_UNAVAILABLE_MESSAGE,
      };
    }

    return await checkTableAvailability(ctx, {
      organizationId: args.organizationId,
      tableId: normTableId,
    });
  },
});
