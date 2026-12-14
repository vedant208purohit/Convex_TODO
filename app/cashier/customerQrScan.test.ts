import { describe, expect, it } from "vitest";
import {
  KeyboardWedgeBuffer,
  looksLikeCustomerQr,
  toDialCode,
  toLocalPhone,
} from "./customerQrScan";

const PAYLOAD = "PRESTCQR1.abcdEFGH1234ijklMNOP5678qrst";

function typeFast(buf: KeyboardWedgeBuffer, text: string, start = 1000, gap = 10) {
  let t = start;
  for (const ch of text) {
    buf.push(ch, t);
    t += gap;
  }
  return t;
}

describe("customerQrScan helpers", () => {
  it("recognises customer QR payloads", () => {
    expect(looksLikeCustomerQr(PAYLOAD)).toBe(true);
    expect(looksLikeCustomerQr(`https://shop.example/?cqr=${PAYLOAD}`)).toBe(true);
    expect(looksLikeCustomerQr("GIFT-1234")).toBe(false);
    expect(looksLikeCustomerQr("")).toBe(false);
  });

  it("splits phone into local digits", () => {
    expect(toLocalPhone("919876543210", "+91")).toBe("9876543210");
    expect(toLocalPhone("9876543210", "+91")).toBe("9876543210");
    expect(toLocalPhone("+1 415 555 0100", "1")).toBe("4155550100");
    expect(toLocalPhone(undefined, "+91")).toBe("");
  });

  it("normalises dial codes", () => {
    expect(toDialCode("91")).toBe("+91");
    expect(toDialCode("+971")).toBe("+971");
    expect(toDialCode(undefined)).toBeUndefined();
  });
});

describe("KeyboardWedgeBuffer", () => {
  it("returns the payload for a fast burst ending in Enter", () => {
    const buf = new KeyboardWedgeBuffer();
    const t = typeFast(buf, PAYLOAD);
    expect(buf.isCapturingCustomerQr).toBe(true);
    expect(buf.push("Enter", t)).toBe(PAYLOAD);
    expect(buf.value).toBe("");
  });

  it("keeps URL-form scans intact", () => {
    const buf = new KeyboardWedgeBuffer();
    const url = `https://shop.example/menu?cqr=${PAYLOAD}`;
    const t = typeFast(buf, url);
    expect(buf.push("Tab", t)).toBe(url);
  });

  it("ignores slow human typing", () => {
    const buf = new KeyboardWedgeBuffer(100);
    const t = typeFast(buf, PAYLOAD, 1000, 250);
    expect(buf.push("Enter", t)).toBeNull();
  });

  it("ignores fast bursts that are not customer QRs", () => {
    const buf = new KeyboardWedgeBuffer();
    const t = typeFast(buf, "8901234567890");
    expect(buf.push("Enter", t)).toBeNull();
  });

  it("drops stray keys typed before the scan burst", () => {
    const buf = new KeyboardWedgeBuffer(100);
    buf.push("x", 0);
    const t = typeFast(buf, PAYLOAD, 5000);
    expect(buf.push("Enter", t)).toBe(PAYLOAD);
  });

  it("ignores modifier keys inside the burst", () => {
    const buf = new KeyboardWedgeBuffer();
    let t = 1000;
    for (const ch of PAYLOAD) {
      if (ch >= "A" && ch <= "Z") buf.push("Shift", (t += 5));
      buf.push(ch, (t += 5));
    }
    expect(buf.push("Enter", t + 5)).toBe(PAYLOAD);
  });
});
