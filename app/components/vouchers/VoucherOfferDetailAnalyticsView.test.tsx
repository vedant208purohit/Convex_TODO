import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VoucherOfferDetailAnalyticsView } from "./VoucherOfferDetailAnalyticsView";

describe("VoucherOfferDetailAnalyticsView", () => {
  it("renders offer header, attributes, and action buttons", () => {
    const html = renderToStaticMarkup(
      <VoucherOfferDetailAnalyticsView
        offerName="Royal Gift Voucher"
        startDate="1 Dec 2026"
        endDate="31 Dec 2026"
        customerPays="₹4,500"
        voucherValue="₹5,000"
        status="Active"
      />
    );

    expect(html).toContain("Royal Gift Voucher – Analytics");
    expect(html).toContain("Offer Analytics • Dec 2026");
    expect(html).toContain("Start: ");
    expect(html).toContain("1 Dec 2026");
    expect(html).toContain("End: ");
    expect(html).toContain("31 Dec 2026");
    expect(html).toContain("Customer Pays: ");
    expect(html).toContain("₹4,500");
    expect(html).toContain("Voucher Value: ");
    expect(html).toContain("₹5,000");

    expect(html).toContain("Back to Dashboard");
    expect(html).toContain("Export Report");
    expect(html).toContain("Pause Offer");
    expect(html).toContain("Edit Offer");
  });

  it("renders Section 1: Offer Performance Summary with all 8 metrics", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView />);

    expect(html).toContain("01 • Offer Performance Summary");
    expect(html).toContain("Total Vouchers Sold");
    expect(html).toContain("120");
    expect(html).toContain("Total Money Collected");
    expect(html).toContain("₹5,40,000");
    expect(html).toContain("Total Voucher Value Issued");
    expect(html).toContain("₹6,00,000");
    expect(html).toContain("Total Value Redeemed");
    expect(html).toContain("₹2,00,000");
    expect(html).toContain("Remaining Voucher Balance");
    expect(html).toContain("₹4,00,000");
    expect(html).toContain("Available Vouchers");
    expect(html).toContain("52");
    expect(html).toContain("Fully Used Vouchers");
    expect(html).toContain("28");
    expect(html).toContain("Expired Vouchers");
    expect(html).toContain("4");
  });

  it("renders Section 2 & 3: Sales Performance and Redemption Performance charts", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView />);

    expect(html).toContain("02 • Sales Performance");
    expect(html).toContain("Royal Gift Voucher Sales");
    expect(html).toContain("7 Days");
    expect(html).toContain("30 Days");
    expect(html).toContain("Voucher Value Issued (₹)");
    expect(html).toContain("Money Collected (₹)");

    expect(html).toContain("03 • Redemption Performance");
    expect(html).toContain("Voucher Usage Over Time");
    expect(html).toContain("daily");
    expect(html).toContain("weekly");
    expect(html).toContain("monthly");
    expect(html).toContain("Mon");
    expect(html).toContain("Sun");
  });

  it("renders Section 4 & 9: Status Breakdown and Redemption Channel", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView />);

    expect(html).toContain("04 • Voucher Status Breakdown");
    expect(html).toContain("Distribution of 120 Issued Vouchers");
    expect(html).toContain("52");
    expect(html).toContain("(43.3%)");
    expect(html).toContain("34");
    expect(html).toContain("(28.3%)");
    expect(html).toContain("28");
    expect(html).toContain("(23.3%)");
    expect(html).toContain("4");
    expect(html).toContain("(3.3%)");

    expect(html).toContain("09 • Redemption Channel");
    expect(html).toContain("POS vs QR Ordering");
    expect(html).toContain("Cashier POS Redemptions");
    expect(html).toContain("64%");
    expect(html).toContain("QR Ordering Redemptions");
    expect(html).toContain("36%");
  });

  it("renders Section 5 & 6: Customer Purchase Insights & Gifting Performance", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView />);

    expect(html).toContain("05 • Customer Purchase Insights");
    expect(html).toContain("Unique Buyers");
    expect(html).toContain("104");
    expect(html).toContain("Repeat Buyers");
    expect(html).toContain("16");
    expect(html).toContain("Aarav Mehta");
    expect(html).toContain("Priya Nair");
    expect(html).toContain("Rohan Kapoor");

    expect(html).toContain("06 • Gifting Performance");
    expect(html).toContain("Total Gifted Vouchers");
    expect(html).toContain("48");
    expect(html).toContain("Purchased for Self");
    expect(html).toContain("72");
    expect(html).toContain("Ananya Sharma");
    expect(html).toContain("Vikram Joshi");
    expect(html).toContain("GTS-GIFT-8K92-45PX");
  });

  it("renders Section 7 & 8: Branch-Wise & Order Type Performance", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView />);

    expect(html).toContain("07 • Branch-Wise Performance");
    expect(html).toContain("GTS Main Branch");
    expect(html).toContain("GTS Indiranagar");
    expect(html).toContain("GTS Koramangala");

    expect(html).toContain("08 • Order Type Performance");
    expect(html).toContain("Dine-in");
    expect(html).toContain("₹1,42,000");
    expect(html).toContain("Takeaway");
    expect(html).toContain("₹38,000");
    expect(html).toContain("Delivery");
    expect(html).toContain("₹20,000");
  });

  it("renders Section 10 & 11: Issued Voucher List and Redemption History", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView />);

    expect(html).toContain("10 • Issued Voucher List");
    expect(html).toContain("GTS-GIFT-8K92-45PX");
    expect(html).toContain("GTS-GIFT-3M14-77LQ");
    expect(html).toContain("GTS-GIFT-9P21-10ZR");
    expect(html).toContain("GTS-GIFT-1X44-88WT");

    expect(html).toContain("11 • Redemption History");
    expect(html).toContain("#ORD-9042");
    expect(html).toContain("#ORD-8911");
  });

  it("renders Section 12 & 13: Activity History and Performance Insights", () => {
    const html = renderToStaticMarkup(<VoucherOfferDetailAnalyticsView />);

    expect(html).toContain("12 • Offer Activity History");
    expect(html).toContain("Offer Resumed");
    expect(html).toContain("Offer Paused");
    expect(html).toContain("Offer Edited");
    expect(html).toContain("Offer Published");
    expect(html).toContain("Offer Created");

    expect(html).toContain("13 • Performance Insights");
    expect(html).toContain("Best-Selling Period");
    expect(html).toContain("Highest-Performing Branch");
    expect(html).toContain("Most Common Redemption Method");
    expect(html).toContain("Average Redemption Amount");
    expect(html).toContain("Unused Voucher Balance");
    expect(html).toContain("Vouchers Approaching Expiry");
  });
});
