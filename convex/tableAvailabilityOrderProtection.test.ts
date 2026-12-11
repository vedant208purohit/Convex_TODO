/// <reference types="vite/client" />
import { describe, expect, test } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

describe("Table Availability & POS-User Order Protection Suite", () => {
  async function setupStore() {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_user" });
    const asCaptain = t.withIdentity({ subject: "captain_user" });
    const asCashier = t.withIdentity({ subject: "cashier_user" });

    const orgId = await t.mutation(api.organizations.create, {
      name: "Ruby Bistro",
      ownerClerkId: "admin_user",
    });

    await t.run(async (ctx) => {
      await ctx.db.patch(orgId, {
        isDineIn: true,
        isTakeAway: true,
        isDelivery: true,
      });
    });

    await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: "captain_user",
      userType: ["captain"],
    });

    await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: "cashier_user",
      userType: ["cashier"],
    });

    const itemId = await t.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Margherita Pizza",
      price: 29900,
    });

    const layoutId = await asAdmin.mutation(api.organizationLayouts.create, {
      name: "Main Hall",
    });

    const t1Id = await asAdmin.mutation(api.organizationTables.create, {
      tableNumber: "T1",
      seatingCapacity: 4,
      layoutId,
    });

    const t2Id = await asAdmin.mutation(api.organizationTables.create, {
      tableNumber: "T2",
      seatingCapacity: 4,
      layoutId,
    });

    const t1Qr = await asAdmin.mutation(api.organizationQrCodes.create, {
      name: "Table T1 QR",
      qrType: "DineIn",
      tableId: t1Id,
      tableNumber: "T1",
      organizationId: orgId,
    });

    return { t, asAdmin, asCaptain, asCashier, orgId, itemId, t1Id, t2Id, t1Qr };
  }

  function makeCustomerDineInPayload(
    orgId: any,
    itemId: any,
    overrides: Record<string, any> = {}
  ) {
    return {
      organizationId: orgId,
      orderType: "DineIn" as const,
      orderSource: "PREST-QR",
      customerName: "Walk-in Customer",
      customerPhone: "+919876543210",
      paymentMode: "Cash",
      paymentStatus: "Pending" as const,
      items: [{ itemId, quantity: 1 }],
      ...overrides,
    };
  }

  test("1. Captain books T1 (isBlock) -> POS-user dine-in disabled & rejected", async () => {
    const { t, asCaptain, orgId, itemId, t1Id } = await setupStore();

    await asCaptain.mutation(api.organizationTables.toggleTableBlock, {
      id: t1Id,
      isBlock: true,
    });

    const availability = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(availability.available).toBe(false);
    expect(availability.errorCode).toBe("TABLE_UNAVAILABLE");

    const session = await t.query(api.organizationQrCodes.resolveCustomerSession, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(session.errorCode).toBe("TABLE_BLOCKED");
    expect(session.table?.isAvailable).toBe(false);
    expect(session.organization?._id).toBe(orgId);

    await expect(
      t.mutation(
        api.orders.createOrder,
        makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
      )
    ).rejects.toThrow("This table is currently occupied");
  });

  test("2. Cashier books T1 via reservation queue -> POS-user dine-in disabled & rejected", async () => {
    const { t, asAdmin, orgId, itemId, t1Id } = await setupStore();
    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);

    await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "reservation",
      totalGuests: 4,
      reservationDate: today,
      reservationTime: now + 15 * 60 * 1000,
      tableId: t1Id,
    });

    const availability = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(availability.available).toBe(false);
    expect(availability.reason).toBe("ACTIVE_RESERVATION");

    await expect(
      t.mutation(
        api.orders.createOrder,
        makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
      )
    ).rejects.toThrow("This table is currently occupied");
  });

  test("3. Captain creates active order on T1 -> Customer order rejected & Captain order preserved", async () => {
    const { t, asCaptain, orgId, itemId, t1Id } = await setupStore();

    const captainOrder = await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t1Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 2 }],
    });

    await expect(
      t.mutation(
        api.orders.createOrder,
        makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
      )
    ).rejects.toThrow("This table is currently occupied");

    const tableDoc = await t.run(async (ctx) => ctx.db.get(t1Id));
    expect(tableDoc?.currentOrderId).toBe(captainOrder.orderId);

    const preservedOrder = await t.run(async (ctx) => ctx.db.get(captainOrder.orderId));
    expect(preservedOrder?.orderSource).toBe("Prest-Captain");
    expect(preservedOrder?.isCompleted).toBe(false);
    expect(preservedOrder?.isRejected).toBe(false);
  });

  test("4. Cashier creates active order on T1 -> Customer order rejected & Cashier order preserved", async () => {
    const { t, asCashier, orgId, itemId, t1Id } = await setupStore();

    const cashierOrder = await asCashier.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Cashier",
      tableId: t1Id,
      cashierUserId: "cashier_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });

    await expect(
      t.mutation(
        api.orders.createOrder,
        makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
      )
    ).rejects.toThrow("This table is currently occupied");

    const tableDoc = await t.run(async (ctx) => ctx.db.get(t1Id));
    expect(tableDoc?.currentOrderId).toBe(cashierOrder.orderId);
  });

  test("5. Customer attempts direct API submission for occupied T1 via qrId only -> Backend rejects", async () => {
    const { t, asCaptain, orgId, itemId, t1Id, t1Qr } = await setupStore();

    await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t1Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });

    await expect(
      t.mutation(
        api.orders.createOrder,
        makeCustomerDineInPayload(orgId, itemId, { qrId: t1Qr._id })
      )
    ).rejects.toThrow("This table is currently occupied");
  });

  test("6. Customer attempts to order on available T2 -> Order succeeds", async () => {
    const { t, asCaptain, orgId, itemId, t1Id, t2Id } = await setupStore();

    await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t1Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });

    const t2Order = await t.mutation(
      api.orders.createOrder,
      makeCustomerDineInPayload(orgId, itemId, { tableId: t2Id })
    );
    expect(t2Order.orderId).toBeDefined();
    const t2Doc = await t.run(async (ctx) => ctx.db.get(t2Id));
    expect(t2Doc?.currentOrderId).toBe(t2Order.orderId);
  });

  test("7. T1 booking is cancelled -> Availability becomes true", async () => {
    const { t, asAdmin, orgId, itemId, t1Id } = await setupStore();
    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);

    const queue = await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "reservation",
      totalGuests: 2,
      reservationDate: today,
      reservationTime: now,
      tableId: t1Id,
    });

    expect(
      (await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available
    ).toBe(false);

    await asAdmin.mutation(api.organizationQueues.update, {
      id: queue._id,
      queueStatus: "cancelled_by_admin",
    });

    expect(
      (await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available
    ).toBe(true);

    const customerOrder = await t.mutation(
      api.orders.createOrder,
      makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
    );
    expect(customerOrder.orderId).toBeDefined();
  });

  test("8. T1 order is completed and released -> POS-user ordering enabled", async () => {
    const { t, asCaptain, orgId, itemId, t1Id } = await setupStore();

    const captainOrder = await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t1Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });

    await asCaptain.mutation(api.orders.completeOrder, {
      orderId: captainOrder.orderId,
    });

    const availability = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(availability.available).toBe(true);

    const customerOrder = await t.mutation(
      api.orders.createOrder,
      makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
    );
    expect(customerOrder.orderId).toBeDefined();
  });

  test("9. Historical completed or expired booking exists -> Does not incorrectly block T1", async () => {
    const { t, asAdmin, orgId, itemId, t1Id } = await setupStore();
    const yesterdayMs = Date.now() - 24 * 60 * 60 * 1000;
    const yesterdayStr = new Date(yesterdayMs).toISOString().slice(0, 10);

    // Completed historical booking
    const completedQueue = await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "reservation",
      totalGuests: 2,
      reservationDate: yesterdayStr,
      reservationTime: yesterdayMs,
      tableId: t1Id,
    });
    await asAdmin.mutation(api.organizationQueues.update, {
      id: completedQueue._id,
      queueStatus: "completed",
    });

    // Expired historical booking (window ended > 1 hour ago)
    await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "reservation",
      totalGuests: 2,
      reservationDate: yesterdayStr,
      reservationTime: yesterdayMs,
      tableId: t1Id,
    });

    const availability = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(availability.available).toBe(true);

    const customerOrder = await t.mutation(
      api.orders.createOrder,
      makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
    );
    expect(customerOrder.orderId).toBeDefined();
  });

  test("10. Two requests attempt to claim T1 simultaneously -> No conflicting active orders", async () => {
    const { t, asCaptain, orgId, itemId, t1Id } = await setupStore();

    const results = await Promise.allSettled([
      asCaptain.mutation(api.orders.createOrder, {
        organizationId: orgId,
        orderType: "DineIn",
        orderSource: "Prest-Captain",
        tableId: t1Id,
        waiterUserId: "captain_user",
        paymentMode: "Pending",
        paymentStatus: "Pending",
        items: [{ itemId, quantity: 1 }],
      }),
      t.mutation(
        api.orders.createOrder,
        makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const activeOrders = await t.run(async (ctx) =>
      (await ctx.db.query("orders").collect()).filter(
        (o) => o.tableId === t1Id && !o.isCompleted && !o.isRejected
      )
    );
    expect(activeOrders).toHaveLength(1);
  });

  test("11. Customer orders takeaway while T1 is occupied -> Existing functionality unaffected", async () => {
    const { t, asCaptain, orgId, itemId, t1Id } = await setupStore();

    await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t1Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });

    const takeawayOrder = await t.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "TakeAway",
      orderSource: "PREST-QR",
      customerName: "Takeaway Guest",
      customerPhone: "+919876543210",
      paymentMode: "Cash",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });
    expect(takeawayOrder.orderId).toBeDefined();
  });

  test("12. Customer orders delivery while T1 is occupied -> Existing functionality unaffected", async () => {
    const { t, asCaptain, orgId, itemId, t1Id } = await setupStore();

    await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t1Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });

    const deliveryOrder = await t.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "Delivery",
      orderSource: "PREST-QR",
      customerName: "Delivery Guest",
      customerPhone: "+919876543210",
      paymentMode: "Cash",
      paymentStatus: "Pending",
      deliveryAddress: {
        addressLine1: "123 Main St",
        city: "Mumbai",
        zipCode: "400001",
      },
      items: [{ itemId, quantity: 1 }],
    });
    expect(deliveryOrder.orderId).toBeDefined();
  });

  test("13. Customer has old QR page open after table release -> Fresh availability validated", async () => {
    const { t, asCaptain, orgId, itemId, t1Id } = await setupStore();

    const captainOrder = await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t1Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });

    expect(
      (await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available
    ).toBe(false);

    await asCaptain.mutation(api.organizationTables.clearOrder, { id: t1Id });

    expect(
      (await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available
    ).toBe(true);

    const customerOrder = await t.mutation(
      api.orders.createOrder,
      makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
    );
    expect(customerOrder.orderId).toBeDefined();
    expect(customerOrder.orderId).not.toBe(captainOrder.orderId);
  });

  test("14. Table isolation matrix: T2 occupied does not block T1 (and vice versa)", async () => {
    const { t, asCaptain, orgId, itemId, t1Id, t2Id } = await setupStore();

    // Both free initially
    expect((await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available).toBe(true);
    expect((await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t2Id })).available).toBe(true);

    // T2 occupied, T1 free
    const t2Order = await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t2Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });

    expect((await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available).toBe(true);
    expect((await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t2Id })).available).toBe(false);

    // Customer submits T1 order while T2 is occupied -> Allowed; T2 -> Rejected
    const t1CustomerOrder = await t.mutation(
      api.orders.createOrder,
      makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
    );
    expect(t1CustomerOrder.orderId).toBeDefined();

    await expect(
      t.mutation(api.orders.createOrder, makeCustomerDineInPayload(orgId, itemId, { tableId: t2Id }))
    ).rejects.toThrow("This table is currently occupied");

    // Both occupied now
    expect((await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available).toBe(false);
    expect((await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t2Id })).available).toBe(false);

    // Release T2 -> T2 becomes available while T1 remains occupied
    await asCaptain.mutation(api.orders.completeOrder, { orderId: t2Order.orderId });
    expect((await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available).toBe(false);
    expect((await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t2Id })).available).toBe(true);
  });

  test("15. QR resolution precedence: T1 qrId resolves T1 even if stale T2 tableId was passed", async () => {
    const { t, asCaptain, orgId, itemId, t1Id, t2Id, t1Qr } = await setupStore();

    // Occupy T2
    await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t2Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });

    const session = await t.query(api.organizationQrCodes.resolveCustomerSession, {
      organizationId: orgId,
      qrId: t1Qr._id,
      tableId: t2Id, // stale tableId from previous scan
    });
    expect(session.valid).toBe(true);
    expect(session.table?._id).toBe(t1Id);
    expect(session.table?.tableNumber).toBe("T1");
    expect(session.table?.isAvailable).toBe(true);
  });

  test("16. Multi-store isolation: Store A T1 occupied does not block Store B T1 with same tableNumber", async () => {
    const { t, asAdmin, asCaptain, orgId: orgAId, itemId: itemAId, t1Id: storeAT1Id } = await setupStore();

    // Occupy Store A's T1
    await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgAId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: storeAT1Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId: itemAId, quantity: 1 }],
    });

    // Create Store B with its own T1
    const orgBId = await t.mutation(api.organizations.create, {
      name: "Store B",
      ownerClerkId: "admin_user",
    });
    const itemBId = await t.mutation(api.menu.createItem, {
      organizationId: orgBId,
      name: "Pasta",
      price: 19900,
    });
    const storeBT1Id = await asAdmin.mutation(api.organizationTables.create, {
      tableNumber: "T1",
      seatingCapacity: 4,
    });

    const storeBAvailability = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgBId,
      tableId: storeBT1Id,
    });
    expect(storeBAvailability.available).toBe(true);

    const storeBOrder = await t.mutation(
      api.orders.createOrder,
      makeCustomerDineInPayload(orgBId, itemBId, { tableId: storeBT1Id })
    );
    expect(storeBOrder.orderId).toBeDefined();
  });

  test("17. Customer places & pays for 1st POS-user order on T1 -> 2nd independent order allowed, 1st order & payment preserved", async () => {
    const { t, orgId, itemId, t1Id } = await setupStore();

    // 1. Customer places 1st order (Pending payment)
    const firstOrder = await t.mutation(
      api.orders.createOrder,
      makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
    );
    expect(firstOrder.orderId).toBeDefined();

    // While Pending, a 2nd independent order is blocked
    expect(
      (await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available
    ).toBe(false);
    await expect(
      t.mutation(api.orders.createOrder, makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id }))
    ).rejects.toThrow("This table is currently occupied");

    // 2. Customer completes payment for 1st order
    await t.mutation(api.orders.confirmOrderPayment, {
      orderId: firstOrder.orderId,
      paymentMode: "Razorpay",
      transactionReference: "pay_first_123",
    });

    // Now table is available for a 2nd order from the same table
    const availAfterPay = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(availAfterPay.available).toBe(true);
    expect(availAfterPay.status).toBe("AVAILABLE");

    // 3. Customer places 2nd order on T1
    const secondOrder = await t.mutation(
      api.orders.createOrder,
      makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
    );
    expect(secondOrder.orderId).toBeDefined();
    expect(secondOrder.orderId).not.toBe(firstOrder.orderId);
    expect(secondOrder.orderNumber).not.toBe(firstOrder.orderNumber);

    // 4. Verify 1st paid order and its payment record remain intact and unmodified
    const firstOrderDoc = await t.run(async (ctx) => ctx.db.get(firstOrder.orderId));
    expect(firstOrderDoc?.paymentStatus).toBe("Paid");
    expect(firstOrderDoc?.isCompleted).toBe(false);
    expect(firstOrderDoc?.isRejected).toBe(false);

    const firstOrderPayments = await t.run(async (ctx) =>
      (await ctx.db.query("orderPayments").collect()).filter(
        (p) => p.orderId === firstOrder.orderId
      )
    );
    expect(firstOrderPayments).toHaveLength(1);
    expect(firstOrderPayments[0].transactionReference).toBe("pay_first_123");
  });

  test("18. Failed payment on POS-user order does NOT unlock table for a 2nd independent order", async () => {
    const { t, orgId, itemId, t1Id } = await setupStore();

    const firstOrder = await t.mutation(
      api.orders.createOrder,
      makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id })
    );

    await t.run(async (ctx) => {
      await ctx.db.patch(firstOrder.orderId, { paymentStatus: "Failed" });
    });

    const avail = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(avail.available).toBe(false);
    expect(avail.status).toBe("OCCUPIED");

    await expect(
      t.mutation(api.orders.createOrder, makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id }))
    ).rejects.toThrow("This table is currently occupied");
  });

  test("19. Captain/Cashier paid but uncompleted order STILL blocks POS-user orders", async () => {
    const { t, asCaptain, orgId, itemId, t1Id } = await setupStore();

    const captainOrder = await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t1Id,
      waiterUserId: "captain_user",
      paymentMode: "Cash",
      paymentStatus: "Paid",
      items: [{ itemId, quantity: 1 }],
    });

    const avail = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(avail.available).toBe(false);
    expect(avail.activeOrderId).toBe(captainOrder.orderId);

    await expect(
      t.mutation(api.orders.createOrder, makeCustomerDineInPayload(orgId, itemId, { tableId: t1Id }))
    ).rejects.toThrow("This table is currently occupied");
  });
});
