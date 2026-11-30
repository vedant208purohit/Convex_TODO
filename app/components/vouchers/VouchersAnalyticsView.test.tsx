import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VouchersAnalyticsView } from "./VouchersAnalyticsView";

describe("VouchersAnalyticsView", () => {
  it("renders Overall Voucher Analytics page header and subtitle", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Overall Voucher Analytics");
    expect(html).toContain("Understand voucher sales, customer usage and restaurant performance");
    expect(html).toContain("Oct 1 – Oct 30, 2024");
    expect(html).toContain("Export Report");
  });

  it("renders all global date presets and filter dropdowns", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Today");
    expect(html).toContain("Yesterday");
    expect(html).toContain("Last 7 Days");
    expect(html).toContain("Last 30 Days");
    expect(html).toContain("This Month");
    expect(html).toContain("Last Month");
    expect(html).toContain("Custom Date Range");

    expect(html).toContain("Restaurant Branch");
    expect(html).toContain("Voucher Offer");
    expect(html).toContain("Order Type");
    expect(html).toContain("Redemption Channel");
  });

  it("renders all 8 KPI cards with correct metric values and comparison badges", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Total Active Offers");
    expect(html).toContain("Total Vouchers Sold");
    expect(html).toContain("Total Money Collected");
    expect(html).toContain("Total Voucher Value Issued");
    expect(html).toContain("Total Voucher Value Redeemed");
    expect(html).toContain("Remaining Voucher Balance");
    expect(html).toContain("Total Unique Buyers");
    expect(html).toContain("Average Voucher Purchase Value");

    expect(html).toContain("312");
    expect(html).toContain("₹9,48,000");
    expect(html).toContain("₹10,56,000");
    expect(html).toContain("₹4,25,000");
    expect(html).toContain("₹6,31,000");
    expect(html).toContain("268");
    expect(html).toContain("₹3,038");
  });

  it("renders Voucher Sales & Redemption Trend chart with granularity toggles and legend", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Voucher Sales &amp; Redemption Trend");
    expect(html).toContain("daily");
    expect(html).toContain("weekly");
    expect(html).toContain("monthly");
    expect(html).toContain("Money Collected from Voucher Sales");
    expect(html).toContain("Voucher Value Redeemed");
    expect(html).toContain("Remaining Voucher Value");
    expect(html).toContain("trendChartSvg");
  });

  it("renders Voucher Performance by Offer table with all 4 offers and details", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Voucher Performance by Offer");
    expect(html).toContain("Royal Gift Voucher");
    expect(html).toContain("Family Dining Voucher");
    expect(html).toContain("Weekend Special Gift");
    expect(html).toContain("Birthday Gift Voucher");
    expect(html).toContain("42.9%");
    expect(html).toContain("₹5,04,000");
  });

  it("renders Voucher Status Breakdown donut chart and Order Type / Channel bars", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Voucher Status Breakdown");
    expect(html).toContain("124 (39.7%)");
    expect(html).toContain("88 (28.2%)");
    expect(html).toContain("72 (23.1%)");
    expect(html).toContain("18 (5.8%)");
    expect(html).toContain("10 (3.2%)");

    expect(html).toContain("Order Type &amp; Redemption Channel");
    expect(html).toContain("Dine-in");
    expect(html).toContain("68%");
    expect(html).toContain("Takeaway");
    expect(html).toContain("22%");
    expect(html).toContain("Delivery");
    expect(html).toContain("10%");
    expect(html).toContain("Cashier POS");
    expect(html).toContain("62%");
    expect(html).toContain("Customer QR Ordering");
    expect(html).toContain("38%");
  });

  it("renders Customer Purchase & Gifting Insights with patron table", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Customer Purchase &amp; Gifting Insights");
    expect(html).toContain("Total Voucher Buyers");
    expect(html).toContain("Purchased as Gifts");
    expect(html).toContain("Kept by Buyers");
    expect(html).toContain("Total Recipients");
    expect(html).toContain("Repeat Voucher Buyers");

    expect(html).toContain("Aarav Mehta");
    expect(html).toContain("+91 98204 51230");
    expect(html).toContain("Priya Nair");
    expect(html).toContain("Rohan Deshmukh");
  });

  it("renders Branch-Wise Voucher Performance and Expiry / Insights sections", () => {
    const html = renderToStaticMarkup(<VouchersAnalyticsView />);

    expect(html).toContain("Branch-Wise Voucher Performance");
    expect(html).toContain("GTS Main Branch");
    expect(html).toContain("GTS Satellite Branch");
    expect(html).toContain("GTS Central Branch");

    expect(html).toContain("Expiry &amp; Unused Value");
    expect(html).toContain("Expiring in 7 Days");
    expect(html).toContain("14 vouchers");
    expect(html).toContain("₹28,500 at risk");

    expect(html).toContain("Performance Insights");
    expect(html).toContain("Royal Gift Voucher is your best-selling offer");
    expect(html).toContain("Dine-in is the most common voucher redemption type");
    expect(html).toContain("GTS Main Branch has the highest voucher usage");
  });
});
