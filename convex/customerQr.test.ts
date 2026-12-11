/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import {
  CUSTOMER_QR_PREFIX,
  CUSTOMER_QR_TTL_MS,
  parseCustomerQrPayload,
} from "./customerQr";

const modules = import.meta.glob("./**/*.*s");

async function setup() {
  const t = convexTest(schema, modules);
  const adminClerkId = "user_admin_customer_qr";
  const orgId = await t.mutation(api.organizations.create, {
    name: "QR Bistro",
    ownerClerkId: adminClerkId,
  });
  const customerClerkId = "user_customer_qr";
  const customerId = await t.run(async (ctx) =>
    ctx.db.insert("customers", {
      firstName: "Asha",
      lastName: "Patel",
      phone: "9876500011",
      countryCode: "+91",
      email: "asha@example.com",
      clerkUserId: customerClerkId,
      isPhoneVerified: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  );
  return {
    t,
    orgId,
    customerId,
    asAdmin: t.withIdentity({ subject: adminClerkId }),
    asCustomer: t.withIdentity({ subject: customerClerkId }),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("customer QR identification", () => {
  test("customer gets an opaque payload that staff can resolve", async () => {
    const { orgId, customerId, asAdmin, asCustomer } = await setup();

    const issued = await asCustomer.mutation(api.customerQr.issueMyCustomerQr, {});
    expect(issued.status).toBe("ok");
    if (issued.status !== "ok") return;
    expect(issued.payload.startsWith(CUSTOMER_QR_PREFIX)).toBe(true);
    // Never leaks the id, phone or email.
    expect(issued.payload).not.toContain(customerId);
    expect(issued.payload).not.toContain("9876500011");
    expect(issued.payload).not.toContain("asha");
    expect(issued.displayName).toBe("Asha Patel");

    const resolved = await asAdmin.mutation(api.customerQr.resolveCustomerQr, {
      payload: issued.payload,
      organizationId: orgId,
    });
    expect(resolved.status).toBe("ok");
    if (resolved.status !== "ok") return;
    expect(resolved.customer._id).toBe(customerId);
    expect(resolved.customer.phone).toBe("9876500011");

    // Re-scannable while valid (e.g. Queue then Cashier).
    const again = await asAdmin.mutation(api.customerQr.resolveCustomerQr, {
      payload: issued.payload,
      organizationId: orgId,
    });
    expect(again.status).toBe("ok");
  });

  test("only a hash of the token is stored", async () => {
    const { t, asCustomer } = await setup();
    const issued = await asCustomer.mutation(api.customerQr.issueMyCustomerQr, {});
    if (issued.status !== "ok") throw new Error("expected ok");
    const token = issued.payload.slice(CUSTOMER_QR_PREFIX.length);
    const rows = await t.run((ctx) => ctx.db.query("customerQrTokens").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toContain(token);
    expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  test("expired tokens are rejected", async () => {
    vi.useFakeTimers();
    const { orgId, asAdmin, asCustomer } = await setup();
    const issued = await asCustomer.mutation(api.customerQr.issueMyCustomerQr, {});
    if (issued.status !== "ok") throw new Error("expected ok");

    vi.advanceTimersByTime(CUSTOMER_QR_TTL_MS + 1000);
    const resolved = await asAdmin.mutation(api.customerQr.resolveCustomerQr, {
      payload: issued.payload,
      organizationId: orgId,
    });
    expect(resolved.status).toBe("expired");
  });

  test("non-staff callers cannot resolve a QR", async () => {
    const { t, orgId, asCustomer } = await setup();
    const issued = await asCustomer.mutation(api.customerQr.issueMyCustomerQr, {});
    if (issued.status !== "ok") throw new Error("expected ok");

    await expect(
      asCustomer.mutation(api.customerQr.resolveCustomerQr, {
        payload: issued.payload,
        organizationId: orgId,
      })
    ).rejects.toThrow();
    await expect(
      t.mutation(api.customerQr.resolveCustomerQr, {
        payload: issued.payload,
        organizationId: orgId,
      })
    ).rejects.toThrow();
  });

  test("garbage and forged payloads are invalid", async () => {
    const { orgId, asAdmin } = await setup();
    for (const payload of [
      "https://get-prest.com/queue?queueId=abc",
      "hello",
      `${CUSTOMER_QR_PREFIX}AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`,
    ]) {
      const res = await asAdmin.mutation(api.customerQr.resolveCustomerQr, {
        payload,
        organizationId: orgId,
      });
      expect(res.status).toBe("invalid");
    }
  });

  test("signed-out or unlinked users get no QR", async () => {
    const { t } = await setup();
    expect(
      (await t.mutation(api.customerQr.issueMyCustomerQr, {})).status
    ).toBe("unauthenticated");
    expect(
      (
        await t
          .withIdentity({ subject: "user_without_profile" })
          .mutation(api.customerQr.issueMyCustomerQr, {})
      ).status
    ).toBe("no_customer_profile");
  });

  test("purge removes expired tokens", async () => {
    vi.useFakeTimers();
    const { t, asCustomer } = await setup();
    await asCustomer.mutation(api.customerQr.issueMyCustomerQr, {});
    vi.advanceTimersByTime(CUSTOMER_QR_TTL_MS + 1000);
    const removed = await t.mutation(
      internal.customerQr.purgeExpiredCustomerQrTokens,
      {}
    );
    expect(removed).toBe(1);
  });

  test("payload parser accepts URL form and rejects others", () => {
    const token = "abcdefghijklmnopqrstuvwxyz012345";
    expect(parseCustomerQrPayload(`${CUSTOMER_QR_PREFIX}${token}`)).toBe(token);
    expect(
      parseCustomerQrPayload(
        `https://order.get-prest.com/me?cqr=${CUSTOMER_QR_PREFIX}${token}`
      )
    ).toBe(token);
    expect(parseCustomerQrPayload("PRESTCQR0.x")).toBeNull();
    expect(parseCustomerQrPayload("")).toBeNull();
  });
});
