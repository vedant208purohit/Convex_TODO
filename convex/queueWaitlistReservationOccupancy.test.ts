/// <reference types="vite/client" />
import { describe, expect, test } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

describe("Queue, Waitlist, Reservation & Table Occupancy Integration Suite", () => {
  async function setupStore() {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_user" });
    const asCaptain = t.withIdentity({ subject: "captain_user" });
    const asCustomer = t.withIdentity({ subject: "customer_user" });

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

    const itemId = await t.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Truffle Burger",
      price: 2400,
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

    return { t, asAdmin, asCaptain, asCustomer, orgId, itemId, layoutId, t1Id, t2Id };
  }

  test("Waitlist timing: persists 10, 35, 60 minute estimates and supports editing", async () => {
    const { asAdmin } = await setupStore();
    const today = new Date().toISOString().slice(0, 10);

    const w10 = await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "waitlist",
      totalGuests: 2,
      reservationDate: today,
      estimatedWaitMinutes: 10,
      notes: "Guest 10m",
    });
    const w35 = await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "waitlist",
      totalGuests: 4,
      reservationDate: today,
      estimatedWaitMinutes: 35,
      notes: "Guest 35m",
    });
    const w60 = await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "waitlist",
      totalGuests: 6,
      reservationDate: today,
      estimatedWaitMinutes: 60,
      notes: "Guest 60m",
    });

    expect(w10.estimatedWaitMinutes).toBe(10);
    expect(w35.estimatedWaitMinutes).toBe(35);
    expect(w60.estimatedWaitMinutes).toBe(60);

    const list = await asAdmin.query(api.organizationQueues.list, { queueType: "waitlist" });
    expect(list.find((q: any) => q._id === w10._id)?.estimatedWaitMinutes).toBe(10);
    expect(list.find((q: any) => q._id === w35._id)?.estimatedWaitMinutes).toBe(35);
    expect(list.find((q: any) => q._id === w60._id)?.estimatedWaitMinutes).toBe(60);

    const updated = await asAdmin.mutation(api.organizationQueues.update, {
      id: w10._id,
      estimatedWaitMinutes: 45,
    });
    expect(updated.estimatedWaitMinutes).toBe(45);
  });

  test("Seated waitlist guest occupies T1 across Queue/Captain/Cashier/POS-user until dining session is released", async () => {
    const { t, asAdmin, asCaptain, asCustomer, orgId, itemId, t1Id, t2Id } = await setupStore();
    const today = new Date().toISOString().slice(0, 10);

    const waitlist = await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "waitlist",
      totalGuests: 3,
      reservationDate: today,
      estimatedWaitMinutes: 15,
      notes: "Alice (+919876543210)",
    });

    // Seat waitlist guest at T1 and move queue entry to completed
    await asAdmin.mutation(api.organizationQueues.assignTable, {
      id: waitlist._id,
      tableId: t1Id,
    });
    await asAdmin.mutation(api.organizationQueues.update, {
      id: waitlist._id,
      queueStatus: "completed",
    });

    // T1 is OCCUPIED in listCaptainTables (shared by Queue Table View, Captain, Cashier)
    const tables = await asCaptain.query(api.organizationTables.listCaptainTables, {});
    const t1 = tables.find((tb: any) => tb._id === t1Id);
    const t2 = tables.find((tb: any) => tb._id === t2Id);
    expect(t1?.occupancyStatus).toBe("OCCUPIED");
    expect(t1?.currentQueue?._id).toBe(waitlist._id);
    expect(t1?.currentQueue?.totalGuests).toBe(3);
    expect(t2?.occupancyStatus).toBe("AVAILABLE");

    // POS-user allows T1 ONLY for waitlist_seated (with shared diningSessionId), and T2 is free
    const t1Avail = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(t1Avail.available).toBe(true);
    expect(t1Avail.canOrderDineIn).toBe(true);
    expect(t1Avail.occupancySource).toBe("waitlist_seated");
    expect(t1Avail.diningSessionId).toBeTruthy();
    expect(t1Avail.status).toBe("OCCUPIED");

    const t1WaitlistOrder = await asCustomer.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "PREST-QR",
      tableId: t1Id,
      paymentMode: "Online",
      paymentStatus: "Paid",
      items: [{ itemId, quantity: 1 }],
    });
    expect(t1WaitlistOrder.orderId).toBeDefined();

    const waitlistOrderDoc = await t.run(async (ctx) => ctx.db.get(t1WaitlistOrder.orderId));
    expect(waitlistOrderDoc?.diningSessionId).toBe(t1Avail.diningSessionId);
    expect(waitlistOrderDoc?.queueId).toBe(waitlist._id);

    const t2Order = await asCustomer.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "PREST-QR",
      tableId: t2Id,
      paymentMode: "Cash",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });
    expect(t2Order.orderId).toBeDefined();

    // Captain creates dining order on T1 for the seated guest without overwriting QR order, then settles both
    const t1Order = await asCaptain.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "Prest-Captain",
      tableId: t1Id,
      waiterUserId: "captain_user",
      paymentMode: "Pending",
      paymentStatus: "Pending",
      items: [{ itemId, quantity: 1 }],
    });
    expect(t1Order.orderId).not.toBe(t1WaitlistOrder.orderId);
    await asCaptain.mutation(api.orders.completeOrder, {
      orderId: t1Order.orderId,
      paymentMode: "Cash",
    });

    // T1 is now AVAILABLE again
    const t1After = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(t1After.available).toBe(true);
    expect(t1After.status).toBe("AVAILABLE");
  });

  test("Reservations: future reservation does not block before window; active window marks RESERVED; cancelled/expired releases; arrived seating transitions to OCCUPIED", async () => {
    const { t, asAdmin, asCaptain, asCustomer, orgId, itemId, t1Id, t2Id } = await setupStore();
    const now = Date.now();

    // 1. Future reservation (24h from now) -> T1 remains AVAILABLE right now
    const tomorrowMs = now + 24 * 60 * 60 * 1000;
    const tomorrowStr = new Date(tomorrowMs).toISOString().slice(0, 10);
    await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "reservation",
      totalGuests: 4,
      reservationDate: tomorrowStr,
      reservationTime: tomorrowMs,
      tableId: t1Id,
      notes: "Tomorrow Guest",
    });

    expect(
      (await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available
    ).toBe(true);

    // 2. Active window reservation (15m from now) -> T1 is RESERVED, T2 is AVAILABLE
    const todayStr = new Date(now).toISOString().slice(0, 10);
    const activeRes = await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "reservation",
      totalGuests: 2,
      reservationDate: todayStr,
      reservationTime: now + 15 * 60 * 1000,
      tableId: t1Id,
      notes: "Evening Guest",
    });

    const tablesDuring = await asCaptain.query(api.organizationTables.listCaptainTables, {});
    const t1During = tablesDuring.find((tb: any) => tb._id === t1Id);
    const t2During = tablesDuring.find((tb: any) => tb._id === t2Id);
    expect(t1During?.occupancyStatus).toBe("RESERVED");
    expect(t1During?.activeReservation?._id).toBe(activeRes._id);
    expect(t2During?.occupancyStatus).toBe("AVAILABLE");

    await expect(
      asCustomer.mutation(api.orders.createOrder, {
        organizationId: orgId,
        orderType: "DineIn",
        orderSource: "PREST-QR",
        tableId: t1Id,
        paymentMode: "Cash",
        paymentStatus: "Pending",
        items: [{ itemId, quantity: 1 }],
      })
    ).rejects.toThrow("This table is currently occupied");

    // 3. Cancel reservation -> T1 becomes AVAILABLE
    await asAdmin.mutation(api.organizationQueues.update, {
      id: activeRes._id,
      queueStatus: "cancelled_by_admin",
    });
    expect(
      (await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available
    ).toBe(true);

    // 4. Expired reservation (2h ago) -> T1 remains AVAILABLE
    const pastMs = now - 2 * 60 * 60 * 1000;
    await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "reservation",
      totalGuests: 2,
      reservationDate: new Date(pastMs).toISOString().slice(0, 10),
      reservationTime: pastMs,
      tableId: t1Id,
      notes: "Expired Guest",
    });
    expect(
      (await t.query(api.organizationTables.getTableAvailability, { organizationId: orgId, tableId: t1Id })).available
    ).toBe(true);

    // 5. Arrived reservation seated -> transitions to OCCUPIED dining session
    const arrivedRes = await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "reservation",
      totalGuests: 2,
      reservationDate: todayStr,
      reservationTime: now,
      tableId: t1Id,
      notes: "Arrived Guest",
    });
    await asAdmin.mutation(api.organizationQueues.update, {
      id: arrivedRes._id,
      queueStatus: "arrived",
    });
    await asAdmin.mutation(api.organizationQueues.assignTable, {
      id: arrivedRes._id,
      tableId: t1Id,
    });
    await asAdmin.mutation(api.organizationQueues.update, {
      id: arrivedRes._id,
      queueStatus: "completed",
    });

    const tablesSeated = await asCaptain.query(api.organizationTables.listCaptainTables, {});
    const seatedT1 = tablesSeated.find((tb: any) => tb._id === t1Id);
    expect(seatedT1?.occupancyStatus).toBe("OCCUPIED");
    expect(seatedT1?.occupancySource).toBe("reservation_checked_in");

    // Checked-in reservation guest CAN order via POS-user QR on T1, attached to the same session
    const resAvail = await t.query(api.organizationTables.getTableAvailability, {
      organizationId: orgId,
      tableId: t1Id,
    });
    expect(resAvail.canOrderDineIn).toBe(true);
    expect(resAvail.occupancySource).toBe("reservation_checked_in");
    expect(resAvail.diningSessionId).toBeTruthy();

    const resQrOrder = await asCustomer.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "PREST-QR",
      tableId: t1Id,
      paymentMode: "Online",
      paymentStatus: "Paid",
      items: [{ itemId, quantity: 1 }],
    });
    const resQrOrderDoc = await t.run(async (ctx) => ctx.db.get(resQrOrder.orderId));
    expect(resQrOrderDoc?.diningSessionId).toBe(resAvail.diningSessionId);
    expect(resQrOrderDoc?.queueId).toBe(arrivedRes._id);
  });

  test("Running Late cumulative grace period extends estimatedWaitMinutes without altering createdAt", async () => {
    const { t, asAdmin } = await setupStore();
    const wl = await asAdmin.mutation(api.organizationQueues.create, {
      queueType: "waitlist",
      totalGuests: 2,
      reservationDate: new Date().toISOString().slice(0, 10),
      estimatedWaitMinutes: 35,
      notes: "Late Guest",
    });
    const initialDoc = await t.run(async (ctx) => ctx.db.get(wl._id));
    expect(initialDoc?.estimatedWaitMinutes).toBe(35);

    await asAdmin.mutation(api.organizationQueues.update, {
      id: wl._id,
      queueStatus: "running_late",
      extendWaitMinutes: 10,
    });
    const afterFirst = await t.run(async (ctx) => ctx.db.get(wl._id));
    expect(afterFirst?.estimatedWaitMinutes).toBe(45);
    expect(afterFirst?.createdAt).toBe(initialDoc?.createdAt);

    await asAdmin.mutation(api.organizationQueues.update, {
      id: wl._id,
      queueStatus: "running_late",
      extendWaitMinutes: 20,
    });
    const afterSecond = await t.run(async (ctx) => ctx.db.get(wl._id));
    expect(afterSecond?.estimatedWaitMinutes).toBe(65);
    expect(afterSecond?.createdAt).toBe(initialDoc?.createdAt);
  });
});
