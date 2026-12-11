/// <reference types="vite/client" />
import { describe, expect, test } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.*s");

describe("Table-Session Outstanding Payment & Settle Protection Suite", () => {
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
      await ctx.db.insert("payment_gateway_connections", {
        organizationId: orgId,
        provider: "razorpay",
        status: "connected",
        accountMode: "test",
        connectionType: "api_key",
        isDefault: true,
        connectedAt: Date.now(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: "captain_user",
      userType: ["captain"],
    });

    const cakeId = await t.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Matcha Lava Cake",
      price: 1400,
    });

    const burgerId = await t.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Truffle Umami Burger",
      price: 2400,
    });

    const friesId = await t.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Truffle Fries",
      price: 2000,
    });

    const drinkId = await t.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Yuzu Soda",
      price: 1000,
    });

    const layoutId = await asAdmin.mutation(api.organizationLayouts.create, {
      name: "Main Hall",
    });

    const t1Id = await asAdmin.mutation(api.organizationTables.create, {
      tableNumber: "T1",
      seatingCapacity: 4,
      layoutId,
    });

    return {
      t,
      asAdmin,
      asCaptain,
      asCustomer,
      orgId,
      cakeId,
      burgerId,
      friesId,
      drinkId,
      t1Id,
    };
  }

  test("Full lifecycle: ₹38 paid -> Captain adds ₹20 -> settle blocked -> ₹20 paid -> ₹10 added -> partial ₹5 + ₹5 -> idempotent -> settle & release succeeds", async () => {
    const {
      t,
      asCaptain,
      asCustomer,
      orgId,
      cakeId,
      burgerId,
      friesId,
      drinkId,
      t1Id,
    } = await setupStore();

    // 1. Customer places ₹38 order on T1
    const created = await asCustomer.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "PREST-QR",
      tableId: t1Id,
      customerName: "Vedant",
      customerPhone: "+919876543210",
      paymentMode: "Razorpay",
      paymentStatus: "Pending",
      items: [
        { itemId: cakeId, quantity: 1 },
        { itemId: burgerId, quantity: 1 },
      ],
    });
    expect(created.totalAmount).toBe("38.00");

    // 2. Customer pays ₹38
    const pay1 = await asCustomer.mutation(api.orders.confirmOrderPayment, {
      orderId: created.orderId,
      amountMinor: 3800,
      paymentMode: "Razorpay",
      transactionReference: "rzp_pay_38",
    });
    expect(pay1.paymentStatus).toBe("Paid");
    expect(pay1.netPaid).toBe(3800);
    expect(pay1.remainingDue).toBe(0);

    // 3. Captain adds ₹20 item to the existing order
    await asCaptain.mutation(api.orders.addItemsToExistingOrder, {
      orderId: created.orderId,
      items: [{ itemId: friesId, quantity: 1 }],
    });

    // Verify POS-user My Orders & getOrderDetails & POS-default listCaptainTables
    const detailsAfterAdd = await asCustomer.query(api.orders.getOrderDetails, {
      id: created.orderId,
    });
    expect(detailsAfterAdd?.totalAmount).toBe(5800);
    expect(detailsAfterAdd?.netPaid).toBe(3800);
    expect(detailsAfterAdd?.remainingDue).toBe(2000);
    expect(detailsAfterAdd?.paymentStatus).toBe("Pending");

    const customerList = await asCustomer.query(api.orders.listCustomerOrders, {
      organizationId: orgId,
      orderIds: [created.orderId],
    });
    expect(customerList[0].totalAmount).toBe(5800);
    expect(customerList[0].netPaid).toBe(3800);
    expect(customerList[0].remainingDue).toBe(2000);

    const captainTables = await asCaptain.query(api.organizationTables.listCaptainTables, {});
    const t1Row = captainTables.find((tb: any) => tb._id === t1Id);
    expect(t1Row?.currentOrder?.totalAmount).toBe(5800);
    expect(t1Row?.currentOrder?.netPaid).toBe(3800);
    expect(t1Row?.currentOrder?.remainingDue).toBe(2000);

    // 4. Captain tries to Settle & Free Table (or clearOrder) while ₹20 is remaining -> BLOCKED
    await expect(
      asCaptain.mutation(api.orders.completeOrder, {
        orderId: created.orderId,
        paymentMode: "Cash",
      })
    ).rejects.toThrow("Payment pending: ₹20.00");

    await expect(
      asCaptain.mutation(api.organizationTables.clearOrder, {
        id: t1Id,
      })
    ).rejects.toThrow("Payment pending: ₹20.00");

    // Table must still be occupied
    const tableStillOccupied = await t.run(async (ctx) => ctx.db.get(t1Id));
    expect(tableStillOccupied?.currentOrderId).toBe(created.orderId);

    // 5. Customer pays remaining ₹20
    const pay2 = await asCustomer.mutation(api.orders.confirmOrderPayment, {
      orderId: created.orderId,
      amountMinor: 2000,
      paymentMode: "Razorpay",
      transactionReference: "rzp_pay_20",
    });
    expect(pay2.paymentStatus).toBe("Paid");
    expect(pay2.netPaid).toBe(5800);
    expect(pay2.remainingDue).toBe(0);

    // 6. Duplicate callback for rzp_pay_20 -> idempotent, must NOT double credit
    const dupPay2 = await asCustomer.mutation(api.orders.confirmOrderPayment, {
      orderId: created.orderId,
      amountMinor: 2000,
      paymentMode: "Razorpay",
      transactionReference: "rzp_pay_20",
    });
    expect(dupPay2.netPaid).toBe(5800);
    expect(dupPay2.remainingDue).toBe(0);

    // 7. Captain adds another ₹10 item afterward
    await asCaptain.mutation(api.orders.addItemsToExistingOrder, {
      orderId: created.orderId,
      items: [{ itemId: drinkId, quantity: 1 }],
    });
    const detailsAfter10 = await asCustomer.query(api.orders.getOrderDetails, {
      id: created.orderId,
    });
    expect(detailsAfter10?.totalAmount).toBe(6800);
    expect(detailsAfter10?.netPaid).toBe(5800);
    expect(detailsAfter10?.remainingDue).toBe(1000);

    // 8. Customer pays partial ₹5, then remaining ₹5
    const payPart1 = await asCustomer.mutation(api.orders.confirmOrderPayment, {
      orderId: created.orderId,
      amountMinor: 500,
      paymentMode: "Razorpay",
      transactionReference: "rzp_pay_5a",
    });
    expect(payPart1.netPaid).toBe(6300);
    expect(payPart1.remainingDue).toBe(500);
    expect(payPart1.paymentStatus).toBe("Pending");

    // Still blocked at ₹5 remaining
    await expect(
      asCaptain.mutation(api.orders.completeOrder, { orderId: created.orderId })
    ).rejects.toThrow("Payment pending: ₹5.00");

    const payPart2 = await asCustomer.mutation(api.orders.confirmOrderPayment, {
      orderId: created.orderId,
      amountMinor: 500,
      paymentMode: "Razorpay",
      transactionReference: "rzp_pay_5b",
    });
    expect(payPart2.netPaid).toBe(6800);
    expect(payPart2.remainingDue).toBe(0);
    expect(payPart2.paymentStatus).toBe("Paid");

    // Verify 4 distinct immutable orderPayments records (3800, 2000, 500, 500)
    const ledger = await t.run(async (ctx) =>
      (await ctx.db.query("orderPayments").collect()).filter(
        (p) => p.orderId === created.orderId
      )
    );
    expect(ledger).toHaveLength(4);
    expect(ledger.map((p) => p.amount).sort((a, b) => a - b)).toEqual([500, 500, 2000, 3800]);

    // 9. Now Captain settles and frees the table -> SUCCEEDS without duplicating payment
    await asCaptain.mutation(api.orders.completeOrder, {
      orderId: created.orderId,
    });

    const finalOrder = await t.run(async (ctx) => ctx.db.get(created.orderId));
    expect(finalOrder?.isCompleted).toBe(true);
    expect(finalOrder?.paymentStatus).toBe("Paid");

    const finalTable = await t.run(async (ctx) => ctx.db.get(t1Id));
    expect(finalTable?.currentOrderId).toBeUndefined();

    // No extra orderPayments row inserted on already-paid settlement
    const finalLedger = await t.run(async (ctx) =>
      (await ctx.db.query("orderPayments").collect()).filter(
        (p) => p.orderId === created.orderId
      )
    );
    expect(finalLedger).toHaveLength(4);
  });

  test("Failed payment does not unlock table settlement or reduce remainingDue", async () => {
    const { asCaptain, asCustomer, orgId, cakeId, friesId, t1Id } = await setupStore();

    const created = await asCustomer.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "PREST-QR",
      tableId: t1Id,
      paymentMode: "Razorpay",
      paymentStatus: "Pending",
      items: [{ itemId: cakeId, quantity: 1 }],
    });

    await asCustomer.mutation(api.orders.confirmOrderPayment, {
      orderId: created.orderId,
      amountMinor: 1400,
      paymentMode: "Razorpay",
      transactionReference: "rzp_ok_14",
    });

    await asCaptain.mutation(api.orders.addItemsToExistingOrder, {
      orderId: created.orderId,
      items: [{ itemId: friesId, quantity: 1 }],
    });

    await asCustomer.mutation(api.orders.recordOrderPaymentFailure, {
      orderId: created.orderId,
      paymentMode: "Razorpay",
      transactionReference: "rzp_fail_20",
      errorMessage: "Card declined",
    });

    const details = await asCustomer.query(api.orders.getOrderDetails, { id: created.orderId });
    expect(details?.netPaid).toBe(1400);
    expect(details?.remainingDue).toBe(2000);

    await expect(
      asCaptain.mutation(api.orders.completeOrder, { orderId: created.orderId })
    ).rejects.toThrow("Payment pending: ₹20.00");
  });

  test("Exact ₹1,537.50 + ₹24.60 = ₹1,562.10 PhonePe remaining payment & Settle/Free Table flow", async () => {
    const { t, asCaptain, asCustomer, orgId, t1Id } = await setupStore();

    const pastaId = await t.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Pasta",
      price: 153750,
    });
    const burger2460Id = await t.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Truffle Umami Burger",
      price: 2460,
    });

    const created = await asCustomer.mutation(api.orders.createOrder, {
      organizationId: orgId,
      orderType: "DineIn",
      orderSource: "PREST-QR",
      tableId: t1Id,
      paymentMode: "PhonePe",
      paymentStatus: "Pending",
      items: [{ itemId: pastaId, quantity: 1 }],
    });

    await asCustomer.mutation(api.orders.confirmOrderPayment, {
      orderId: created.orderId,
      amountMinor: 153750,
      paymentMode: "PhonePe",
      transactionReference: "OM_153750",
      providerOrderId: "MT_153750",
    });

    await asCaptain.mutation(api.orders.addItemsToExistingOrder, {
      orderId: created.orderId,
      items: [{ itemId: burger2460Id, quantity: 1 }],
    });

    const beforePay2 = await asCustomer.query(api.orders.getOrderDetails, { id: created.orderId });
    expect(beforePay2?.totalAmount).toBe(156210);
    expect(beforePay2?.netPaid).toBe(153750);
    expect(beforePay2?.remainingDue).toBe(2460);

    await expect(
      asCaptain.mutation(api.orders.completeOrder, { orderId: created.orderId })
    ).rejects.toThrow("Payment pending: ₹24.60");

    // Reconcile PhonePe remaining ₹24.60 payment
    const pay2 = await asCustomer.mutation(api.orders.confirmOrderPayment, {
      orderId: created.orderId,
      amountMinor: 2460,
      paymentMode: "PhonePe",
      transactionReference: "OM_2460",
      providerOrderId: "MT_2460",
    });
    expect(pay2.netPaid).toBe(156210);
    expect(pay2.remainingDue).toBe(0);
    expect(pay2.paymentStatus).toBe("Paid");

    // POS-default Captain/Cashier now sees 0 remaining & can Settle & Free Table
    const tables = await asCaptain.query(api.organizationTables.listCaptainTables, {});
    const t1 = tables.find((tb: any) => tb._id === t1Id);
    expect(t1?.currentOrder?.netPaid).toBe(156210);
    expect(t1?.currentOrder?.remainingDue).toBe(0);

    await asCaptain.mutation(api.orders.completeOrder, { orderId: created.orderId });
    const released = await t.run(async (ctx) => ctx.db.get(t1Id));
    expect(released?.currentOrderId).toBeUndefined();
  });
});
