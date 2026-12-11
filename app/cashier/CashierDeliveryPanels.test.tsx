import React from "react";
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CashierAggregatorDetails,
  CashierDeliveryDetails,
  describeDeliveryQuote,
  parseMapLocation,
} from "./CashierDeliveryPanels";
import { summarizeChannels } from "../components/reports/SalesChannelCard";

describe("parseMapLocation", () => {
  it("reads plain coordinates and Google Maps links", () => {
    expect(parseMapLocation("12.9716, 77.5946")).toEqual({ latitude: 12.9716, longitude: 77.5946 });
    expect(parseMapLocation("https://www.google.com/maps/place/X/@12.93,77.62,17z")).toEqual({
      latitude: 12.93,
      longitude: 77.62,
    });
    expect(parseMapLocation("https://maps.google.com/?q=25.2048,55.2708")).toEqual({
      latitude: 25.2048,
      longitude: 55.2708,
    });
  });

  it("rejects text without a usable location", () => {
    expect(parseMapLocation("")).toBeUndefined();
    expect(parseMapLocation("near the temple")).toBeUndefined();
    expect(parseMapLocation("120.5, 77")).toBeUndefined();
  });
});

describe("describeDeliveryQuote", () => {
  it("explains distance bands with the measured distance", () => {
    expect(describeDeliveryQuote({ amount: 3000, reason: "distance", bandMaxKm: 3 }, 2.44)).toBe(
      "2.4 km from store (up to 3 km band)",
    );
    expect(describeDeliveryQuote({ amount: 0, reason: "free_above" })).toBe("Free delivery on this order size");
  });
});

describe("cashier delivery panels render", () => {
  it("shows the address form and computed fee", () => {
    const html = renderToStaticMarkup(
      <CashierDeliveryDetails
        address={{ addressLine1: "22 Park Ave", city: "Pune", zipCode: "411001" }}
        defaultCity="Pune"
        mapLocationText=""
        instructions="Ring twice"
        customerContact="+91 9876500000"
        feeLabel="₹45.00"
        feeDescription="Flat delivery fee"
        onAddressChange={() => {}}
        onMapLocationTextChange={() => {}}
        onInstructionsChange={() => {}}
      />,
    );
    expect(html).toContain("22 Park Ave");
    expect(html).toContain("₹45.00");
    expect(html).toContain("Flat delivery fee");
    expect(html).not.toContain("Rajesh");
  });

  it("shows commission and payout for the chosen platform", () => {
    const html = renderToStaticMarkup(
      <CashierAggregatorDetails
        platforms={[{ key: "swiggy", name: "Swiggy", enabled: true, commissionBps: 2000 }]}
        platformKey="swiggy"
        externalOrderId="SW-1"
        orderTotalPaise={50000}
        formatMoney={(p) => `₹${(p / 100).toFixed(2)}`}
        onPlatformChange={() => {}}
        onExternalOrderIdChange={() => {}}
      />,
    );
    expect(html).toContain("Swiggy");
    expect(html).toContain("-₹100.00");
    expect(html).toContain("₹400.00");
  });
});

describe("summarizeChannels", () => {
  it("groups legacy and new orders by channel and totals platform payouts", () => {
    const summary = summarizeChannels([
      { totalAmount: 1000, orderSource: "Prest-Cashier", paymentStatus: "Paid" } as never,
      { totalAmount: 2000, orderSource: "PREST-QR", paymentStatus: "Paid" } as never,
      {
        totalAmount: 5000,
        orderSource: "Prest-Aggregator",
        channel: "aggregator",
        paymentStatus: "Paid",
        aggregator: { platformKey: "zomato", platformName: "Zomato", commissionAmount: 1000, payoutAmount: 4000 },
      } as never,
    ]);
    expect(summary.total).toBe(8000);
    expect(summary.channels.map((c) => c.channel)).toEqual(["aggregator", "qr", "pos"]);
    expect(summary.platforms).toEqual([{ name: "Zomato", orders: 1, gross: 5000, commission: 1000, payout: 4000 }]);
  });
});
