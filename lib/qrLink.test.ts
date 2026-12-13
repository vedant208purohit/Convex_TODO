import { describe, expect, it } from "vitest";
import { buildGuestQrLink, isDevStorefront, qrSectionForType } from "./qrLink";

describe("buildGuestQrLink", () => {
  it("builds a dine-in table link on get-prest.com/r", () => {
    expect(
      buildGuestQrLink({
        slug: "Abc",
        qrType: "DineIn",
        params: { qr_id: "q1", table_id: "t1", store: "abc" },
        base: "https://get-prest.com/r",
      }),
    ).toBe("https://get-prest.com/r/abc/menu?qr_id=q1&table_id=t1&type=DineIn");
  });

  it("sends queue QRs to /booking and marks dev stores", () => {
    expect(
      buildGuestQrLink({
        slug: "abc",
        qrType: "Queue",
        params: { qr_id: "q2" },
        devStore: true,
        base: "https://get-prest.com/r/",
      }),
    ).toBe("https://get-prest.com/r/abc/booking?qr_id=q2&type=Queue&env=dev");
  });

  it("maps types to sections", () => {
    expect(qrSectionForType("queue")).toBe("booking");
    expect(qrSectionForType("TakeAway")).toBe("menu");
    expect(qrSectionForType(undefined)).toBe("menu");
  });

  it("detects dev storefronts", () => {
    expect(isDevStorefront("https://abc.dev.get-prest.com/store")).toBe(true);
    expect(isDevStorefront("https://dev-pos-user.get-prest.com/store")).toBe(true);
    expect(isDevStorefront("https://abc.ui.get-prest.com/store")).toBe(false);
    expect(isDevStorefront("not a url")).toBe(false);
  });
});
