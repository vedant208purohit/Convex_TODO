/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
import {
  computeAggregatorFinancials,
  computeDeliveryCharge,
  haversineKm,
  resolveOrderChannel,
  sanitizeAggregatorSettings,
  sanitizeDeliveryChargeSettings,
} from "./orderChannels";

const modules = import.meta.glob("./**/*.*s");

describe("orderChannels pure helpers", () => {
  test("resolveOrderChannel normalizes historical orderSource spellings", () => {
    expect(resolveOrderChannel("Prest-Cashier")).toBe("pos");
    expect(resolveOrderChannel("cashier")).toBe("pos");
    expect(resolveOrderChannel("POS")).toBe("pos");
    expect(resolveOrderChannel(undefined)).toBe("pos");
    expect(resolveOrderChannel("Prest-Captain")).toBe("captain");
    expect(resolveOrderChannel("PREST-QR")).toBe("qr");
    expect(resolveOrderChannel("QR")).toBe("qr");
    expect(resolveOrderChannel("Prest-Online")).toBe("online_store");
    expect(resolveOrderChannel("PREST-DIGITAL-STORE")).toBe("online_store");
    expect(resolveOrderChannel("OnlineStore")).toBe("online_store");
    expect(resolveOrderChannel("Prest-Aggregator")).toBe("aggregator");
    expect(resolveOrderChannel("Prest-Cashier", true)).toBe("aggregator");
  });

  test("computeAggregatorFinancials splits commission and payout in minor units", () => {
    expect(computeAggregatorFinancials(100000, 2250)).toEqual({
      commissionAmount: 22500,
      payoutAmount: 77500,
    });
    expect(computeAggregatorFinancials(999, 3333)).toEqual({
      commissionAmount: 333,
      payoutAmount: 666,
    });
    expect(computeAggregatorFinancials(5000, 0).payoutAmount).toBe(5000);
  });

  test("computeDeliveryCharge handles none, flat, free threshold and distance bands", () => {
    expect(computeDeliveryCharge(undefined, { subTotal: 1000 })).toEqual({
      amount: 0,
      reason: "disabled",
    });
    const flat = { mode: "flat" as const, flatAmount: 4000, distanceBands: [], freeAboveSubtotal: 50000 };
    expect(computeDeliveryCharge(flat, { subTotal: 1000 }).amount).toBe(4000);
    expect(computeDeliveryCharge(flat, { subTotal: 50000 })).toEqual({ amount: 0, reason: "free_above" });

    const bands = {
      mode: "distance" as const,
      flatAmount: 6000,
      distanceBands: [
        { maxKm: 8, amount: 7000 },
        { maxKm: 3, amount: 3000 },
      ],
    };
    expect(computeDeliveryCharge(bands, { subTotal: 1, distanceKm: 2.5 })).toMatchObject({ amount: 3000, bandMaxKm: 3 });
    expect(computeDeliveryCharge(bands, { subTotal: 1, distanceKm: 5 })).toMatchObject({ amount: 7000, bandMaxKm: 8 });
    expect(computeDeliveryCharge(bands, { subTotal: 1, distanceKm: 12 })).toMatchObject({ amount: 7000, reason: "out_of_range" });
    expect(computeDeliveryCharge(bands, { subTotal: 1 })).toEqual({ amount: 6000, reason: "distance_unknown" });
  });

  test("haversineKm is close to known distances", () => {
    // Bengaluru MG Road to Koramangala, about 4 km
    const d = haversineKm({ lat: 12.9756, lng: 77.6066 }, { lat: 12.9352, lng: 77.6245 });
    expect(d).toBeGreaterThan(4);
    expect(d).toBeLessThan(5.5);
  });

  test("sanitizers reject bad input and normalize keys", () => {
    expect(() =>
      sanitizeAggregatorSettings({
        platforms: [
          { key: "", name: "Swiggy", enabled: true, commissionBps: 2000 },
          { key: "", name: "swiggy", enabled: false, commissionBps: 2000 },
        ],
      })
    ).toThrow("listed twice");
    expect(() =>
      sanitizeAggregatorSettings({ platforms: [{ key: "x", name: "X", enabled: true, commissionBps: 12000 }] })
    ).toThrow("between 0% and 100%");
    expect(
      sanitizeAggregatorSettings({ platforms: [{ key: "", name: " Uber Eats ", enabled: true, commissionBps: 3000 }] })
    ).toEqual({ platforms: [{ key: "ubereats", name: "Uber Eats", enabled: true, commissionBps: 3000 }] });

    expect(() =>
      sanitizeDeliveryChargeSettings({ mode: "distance", flatAmount: 0, distanceBands: [] })
    ).toThrow("at least one distance band");
    expect(
      sanitizeDeliveryChargeSettings({
        mode: "distance",
        flatAmount: 100,
        distanceBands: [
          { maxKm: 10, amount: 900 },
          { maxKm: 2, amount: 200 },
        ],
      }).distanceBands.map((b) => b.maxKm)
    ).toEqual([2, 10]);
  });
});

describe("Aggregator and delivery orders through createOrder", () => {
  async function setup() {
    const t = convexTest(schema, modules);
    const adminId = "user_admin_channels_1";
    const orgId = await t.mutation(api.organizations.create, {
      name: "Channel Kitchen",
      ownerClerkId: adminId,
    });
    const asAdmin = t.withIdentity({ subject: adminId });
    const menuId = await t.mutation(api.menu.createMenu, { organizationId: orgId, name: "Main" });
    const categoryId = await t.mutation(api.menu.createCategory, { organizationId: orgId, menuId, name: "Mains" });
    const itemId = await t.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Paneer Tikka",
      price: 40000,
      isGst: false,
    });
    await t.mutation(api.menu.addCategoryItem, { organizationId: orgId, categoryId, itemId });
    return { t, orgId, asAdmin, itemId };
  }

  test("records an aggregator order with commission, payout and channel", async () => {
    const { t, orgId, asAdmin, itemId } = await setup();
    await asAdmin.mutation(api.deliverySettings.updateAggregatorSettings, {
      organizationId: orgId,
      settings: { platforms: [{ key: "swiggy", name: "Swiggy", enabled: true, commissionBps: 2000 }] },
    });

    const res = await asAdmin.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "Delivery",
      orderSource: "Prest-Cashier",
      customerName: "Platform Customer",
      customerPhone: "9000000001",
      paymentMode: "Cash",
      deliveryCharge: 5000,
      aggregator: { platformKey: "swiggy", externalOrderId: " SW-1001 " },
      items: [{ itemId, quantity: 1 }],
    });

    const order = await t.run((ctx) => ctx.db.get(res.orderId));
    expect(order?.channel).toBe("aggregator");
    expect(order?.orderSource).toBe("Prest-Aggregator");
    expect(order?.paymentMode).toBe("Swiggy");
    expect(order?.paymentStatus).toBe("Paid");
    // Platform handles delivery fees, so the store's fee is not added.
    expect(order?.deliveryCharge).toBeUndefined();
    expect(order?.aggregator).toMatchObject({
      platformKey: "swiggy",
      platformName: "Swiggy",
      externalOrderId: "SW-1001",
      commissionBps: 2000,
      commissionAmount: Math.round((order!.totalAmount * 2000) / 10000),
    });
    expect(order!.aggregator!.payoutAmount + order!.aggregator!.commissionAmount).toBe(order!.totalAmount);

    await expect(
      asAdmin.mutation(api.orders.createOrder, {
        organizationId: orgId,
        orderType: "Delivery",
        aggregator: { platformKey: "swiggy", externalOrderId: "sw-1001" },
        items: [{ itemId, quantity: 1 }],
      })
    ).rejects.toThrow("already recorded");

    await asAdmin.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "TakeAway",
      orderSource: "Prest-Cashier",
      paymentMode: "Cash",
      items: [{ itemId, quantity: 2 }],
    });
    const report = await asAdmin.query(api.reports.getSalesByChannelReport, {
      organizationId: orgId,
      fromTimestamp: 0,
      toTimestamp: Date.now() + 1000,
    });
    expect(report.channels.map((c) => c.channel).sort()).toEqual(["aggregator", "pos"]);
    expect(report.platforms).toHaveLength(1);
    expect(report.platforms[0]).toMatchObject({
      platformName: "Swiggy",
      orders: 1,
      commissionAmount: order!.aggregator!.commissionAmount,
      payoutAmount: order!.aggregator!.payoutAmount,
    });
  });

  test("rejects platforms that are not enabled and unauthenticated callers", async () => {
    const { t, orgId, asAdmin, itemId } = await setup();
    await expect(
      asAdmin.mutation(api.orders.createOrder, {
        organizationId: orgId,
        orderType: "Delivery",
        aggregator: { platformKey: "zomato", externalOrderId: "Z1" },
        items: [{ itemId, quantity: 1 }],
      })
    ).rejects.toThrow("not enabled");
    await expect(
      t.mutation(api.orders.createOrder, {
        organizationId: orgId,
        orderType: "Delivery",
        aggregator: { platformKey: "zomato", externalOrderId: "Z1" },
        items: [{ itemId, quantity: 1 }],
      })
    ).rejects.toThrow("Sign in");
  });

  test("applies the store delivery fee when the caller sends none", async () => {
    const { t, orgId, asAdmin, itemId } = await setup();
    await asAdmin.mutation(api.deliverySettings.updateDeliveryChargeSettings, {
      organizationId: orgId,
      settings: { mode: "flat", flatAmount: 4500, distanceBands: [] },
    });
    const res = await asAdmin.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "Delivery",
      orderSource: "Prest-Cashier",
      deliveryInstructions: "  Ring twice  ",
      deliveryAddress: { addressLine1: "12 Lake Road", city: "Pune", zipCode: "411001" },
      items: [{ itemId, quantity: 1 }],
    });
    const order = await t.run((ctx) => ctx.db.get(res.orderId));
    expect(order?.deliveryCharge).toBe(4500);
    expect(order?.channel).toBe("pos");
    expect(order?.deliveryInstructions).toBe("Ring twice");
    expect(order?.totalAmount).toBe(order!.subTotal + 4500);
  });

  test("only admins can change delivery settings", async () => {
    const { t, orgId } = await setup();
    await expect(
      t.withIdentity({ subject: "someone_else" }).mutation(api.deliverySettings.updateDeliveryChargeSettings, {
        organizationId: orgId,
        settings: { mode: "flat", flatAmount: 100, distanceBands: [] },
      })
    ).rejects.toThrow();
  });
});

describe("Cashier dispatch flow", () => {
  async function setupDeliveryOrder(withCoordinates: boolean) {
    const t = convexTest(schema, modules);
    const adminId = "user_admin_dispatch_1";
    const orgId = await t.mutation(api.organizations.create, { name: "Dispatch Diner", ownerClerkId: adminId });
    const asAdmin = t.withIdentity({ subject: adminId });
    await t.run((ctx) =>
      ctx.db.patch(orgId, {
        addressLine1: "1 Market St",
        zipCode: "560001",
        phone: "9000000000",
        latitude: withCoordinates ? 12.97 : undefined,
        longitude: withCoordinates ? 77.59 : undefined,
      })
    );
    const menuId = await t.mutation(api.menu.createMenu, { organizationId: orgId, name: "Main" });
    const categoryId = await t.mutation(api.menu.createCategory, { organizationId: orgId, menuId, name: "Mains" });
    const itemId = await t.mutation(api.menu.createItem, { organizationId: orgId, name: "Dosa", price: 12000, isGst: false });
    await t.mutation(api.menu.addCategoryItem, { organizationId: orgId, categoryId, itemId });
    const res = await asAdmin.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "Delivery",
      orderSource: "Prest-Cashier",
      customerName: "Asha",
      customerPhone: "9876500000",
      deliveryAddress: {
        addressLine1: "22 Park Ave",
        city: "Bengaluru",
        zipCode: "560034",
        latitude: withCoordinates ? 12.93 : undefined,
        longitude: withCoordinates ? 77.62 : undefined,
      },
      items: [{ itemId, quantity: 1 }],
    });
    return { t, asAdmin, orderId: res.orderId };
  }

  test("readiness lists what Porter is missing", async () => {
    const { asAdmin, orderId } = await setupDeliveryOrder(false);
    const readiness = await asAdmin.query(api.orderDelivers.getDispatchReadiness, { orderId });
    expect(readiness?.porterReady).toBe(false);
    expect(readiness?.missing).toEqual(["store map location", "customer map location"]);
  });

  test("readiness passes when both ends have coordinates", async () => {
    const { asAdmin, orderId } = await setupDeliveryOrder(true);
    const readiness = await asAdmin.query(api.orderDelivers.getDispatchReadiness, { orderId });
    expect(readiness?.porterReady).toBe(true);
  });

  test("in-house rider assignment moves through picked up and delivered", async () => {
    const { asAdmin, orderId } = await setupDeliveryOrder(false);
    const { deliveryId } = await asAdmin.mutation(api.orderDelivers.assignInhouseRider, {
      orderId,
      riderName: "  Ravi ",
      riderPhone: "9000011111",
    });
    await expect(
      asAdmin.mutation(api.orderDelivers.assignInhouseRider, { orderId, riderName: "Second" })
    ).rejects.toThrow("already assigned");

    await asAdmin.mutation(api.orderDelivers.updateInhouseDeliveryStatus, { deliveryId, status: "live" });
    await asAdmin.mutation(api.orderDelivers.updateInhouseDeliveryStatus, { deliveryId, status: "ended" });
    const delivery = await asAdmin.query(api.orderDelivers.getDeliveryAttempt, { id: deliveryId });
    expect(delivery?.status).toBe("ended");
    expect(delivery?.partnerInfo?.name).toBe("Ravi");
    expect(delivery?.orderTimings?.orderEndedTime).toBeDefined();

    await expect(
      asAdmin.mutation(api.orderDelivers.updateInhouseDeliveryStatus, { deliveryId, status: "live" })
    ).rejects.toThrow("Cannot move");
  });

  test("unassigning an in-house rider keeps the delivery fee and allows a new rider", async () => {
    const { t, asAdmin, orderId } = await setupDeliveryOrder(false);
    await t.run((ctx) => ctx.db.patch(orderId, { deliveryCharge: 3000 }));
    const { deliveryId } = await asAdmin.mutation(api.orderDelivers.assignInhouseRider, { orderId, riderName: "Ravi" });
    await asAdmin.mutation(api.orderDelivers.unassignInhouseRider, { deliveryId });
    const order = await t.run((ctx) => ctx.db.get(orderId));
    expect(order?.deliveryCharge).toBe(3000);
    const panel = await asAdmin.query(api.orderDelivers.getOrderDeliveryPanel, { orderId });
    expect(panel?.active).toBeNull();
    expect(panel?.history[0].status).toBe("cancelled");
    await asAdmin.mutation(api.orderDelivers.assignInhouseRider, { orderId, riderName: "Meena" });
  });

  test("delivery panel hides for non-staff instead of throwing", async () => {
    const { t, orderId } = await setupDeliveryOrder(false);
    const panel = await t.withIdentity({ subject: "not_staff" }).query(api.orderDelivers.getOrderDeliveryPanel, { orderId });
    expect(panel).toBeNull();
  });

  test("strangers cannot assign riders or move couriers", async () => {
    const { t, orderId } = await setupDeliveryOrder(false);
    const stranger = t.withIdentity({ subject: "not_staff" });
    await expect(
      stranger.mutation(api.orderDelivers.assignInhouseRider, { orderId, riderName: "X" })
    ).rejects.toThrow();
  });
});
