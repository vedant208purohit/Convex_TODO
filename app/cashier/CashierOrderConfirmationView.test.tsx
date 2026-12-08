import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CashierOrderConfirmationView,
  hasConfirmedVoucherRedemption,
} from "./CashierOrderConfirmationView";

const mockUseQuery = vi.fn();

vi.mock("convex/react", () => ({
  useQuery: (...args: any[]) => mockUseQuery(...args),
}));

vi.mock("../utils/generateReceiptPdf", () => ({
  openReceiptPdfInNewTab: vi.fn(),
}));

const activeOrg = {
  _id: "org_1",
  name: "Vedant-Test",
  slug: "vedant-test",
  country: "India",
  defaultCurrencySymbol: "₹",
};

describe("Cashier Order Success Routing & Voucher Receipt Regression", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseQuery.mockReturnValue(undefined);
  });

  it("1-5. Normal orders (Cash, UPI, Card, Razorpay, PhonePe) never route to the gift card receipt", () => {
    for (const paymentMode of ["Cash", "UPI", "Card", "Razorpay", "PhonePe", "Stripe"]) {
      const normalOrder = {
        orderId: "ord_123",
        orderNumber: "ORD-20261208-001",
        tokenNumber: "#01",
        paymentMode,
        paymentStatus: "Paid",
        customerName: "Dhara Patel",
        customerPhone: "+919030184451",
        totalAmount: 45000,
        grossTotalPaise: 45000,
        voucherDeductionPaise: 0,
        discountAmount: 5000, // e.g. loyalty discount must NEVER trigger voucher receipt
        voucherRedemption: null,
      };
      expect(hasConfirmedVoucherRedemption(normalOrder)).toBe(false);
    }
  });

  it("6. Full gift card payment routes to CashierOrderConfirmationView with zero remaining cash/card", () => {
    mockUseQuery.mockReturnValue({ totalAvailableBalance: 455000 });
    const fullVoucherOrder = {
      orderId: "ord_v1",
      orderNumber: "ORD-20261208-002",
      tokenNumber: "#02",
      paymentMode: "Voucher",
      paymentStatus: "Paid",
      customerName: "Dhara Patel",
      customerPhone: "+919030184451",
      grossTotalPaise: 45000,
      totalAmount: 0,
      voucherRedemption: {
        redemptionId: "RDM-001",
        voucherCode: "VCHR-ROYAL-001",
        offerName: "Royal Dining Gift Card",
        redeemedAmount: 45000,
        previousBalance: 500000,
        remainingBalance: 455000,
        currency: "INR",
      },
    };

    expect(hasConfirmedVoucherRedemption(fullVoucherOrder)).toBe(true);

    const html = renderToStaticMarkup(
      <CashierOrderConfirmationView
        completedOrderData={fullVoucherOrder}
        activeOrg={activeOrg}
        cashierName="Vedant Purohit"
        onResetToNewOrder={vi.fn()}
        onPrintThermal={vi.fn()}
      />
    );

    expect(html).toContain("VOUCHER");
    expect(html).toContain("Royal Dining Gift Card");
    expect(html).toContain("VCHR-ROYAL-001");
    expect(html).toContain("Amount Deducted from Voucher");
    expect(html).toContain("Zero balance remaining");
    expect(html).toContain("5,000.00");
    expect(html).toContain("4,550.00");
  });

  it("7-8. Mixed payments (Partial gift card + Cash, Partial gift card + UPI) show both voucher and secondary payment", () => {
    mockUseQuery.mockReturnValue({ totalAvailableBalance: 0 });

    for (const mode of ["Cash", "UPI"] as const) {
      const mixedOrder = {
        orderId: `ord_mix_${mode}`,
        orderNumber: "ORD-20261208-003",
        tokenNumber: "#03",
        paymentMode: mode,
        paymentStatus: "Paid",
        customerName: "Dhara Patel",
        customerPhone: "+919030184451",
        grossTotalPaise: 100000,
        totalAmount: 40000,
        voucherRedemption: {
          redemptionId: `RDM-MIX-${mode}`,
          voucherCode: "VCHR-MIX-001",
          offerName: "Royal Dining Gift Card",
          redeemedAmount: 60000,
          previousBalance: 60000,
          remainingBalance: 0,
          currency: "INR",
        },
      };

      expect(hasConfirmedVoucherRedemption(mixedOrder)).toBe(true);

      const html = renderToStaticMarkup(
        <CashierOrderConfirmationView
          completedOrderData={mixedOrder}
          activeOrg={activeOrg}
          cashierName="Vedant Purohit"
          onResetToNewOrder={vi.fn()}
          onPrintThermal={vi.fn()}
        />
      );

      expect(html).toContain(`VOUCHER + ${mode.toUpperCase()}`);
      expect(html).toContain(`${mode} Collected`);
      expect(html).toContain("400.00");
      expect(html).toContain("600.00");
    }
  });

  it("9-10. Failed/cancelled voucher redemption or subsequent normal order never shows voucher receipt", () => {
    const failedRedemptionOrder = {
      orderId: "ord_fail",
      orderNumber: "ORD-20261208-004",
      paymentMode: "Cash",
      paymentStatus: "Paid",
      totalAmount: 45000,
      appliedVoucherInfo: { voucherCode: "VCHR-STALE", amountPaise: 45000 },
      voucherRedemption: null,
    };
    expect(hasConfirmedVoucherRedemption(failedRedemptionOrder)).toBe(false);

    const zeroAmountRedemption = {
      orderId: "ord_zero",
      voucherRedemption: {
        redemptionId: "RDM-ZERO",
        redeemedAmount: 0,
      },
    };
    expect(hasConfirmedVoucherRedemption(zeroAmountRedemption)).toBe(false);

    const missingIdRedemption = {
      orderId: "ord_noid",
      voucherRedemption: {
        redemptionId: "",
        redeemedAmount: 10000,
      },
    };
    expect(hasConfirmedVoucherRedemption(missingIdRedemption)).toBe(false);
  });
});
