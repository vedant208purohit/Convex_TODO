import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VouchersDashboardView } from "./VouchersDashboardView";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/vouchers-gift-cards",
}));

// Mock PosShell to simplify rendering
vi.mock("../PosShell", () => ({
  PosShell: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="pos-shell">{children}</div>
  ),
}));

describe("VouchersDashboardView", () => {
  it("renders top breadcrumb navigation with Explore Products trail", () => {
    const html = renderToStaticMarkup(<VouchersDashboardView />);

    expect(html).toContain("Marketplace");
    expect(html).toContain("Explore Products");
    expect(html).toContain("Vouchers &amp; Gift Cards");
    expect(html).toContain("chevron_right");
  });

  it("renders navigation tabs including Overall Analytics and Settings", () => {
    const html = renderToStaticMarkup(<VouchersDashboardView />);

    expect(html).toContain("Dashboard");
    expect(html).toContain("Overall Analytics");
    expect(html).toContain("Settings");
  });

  it("renders dashboard header, metrics and create offer CTA", () => {
    const html = renderToStaticMarkup(<VouchersDashboardView />);

    expect(html).toContain("Vouchers &amp; Gift Cards Module");
    expect(html).toContain("Create Voucher Offer");
    expect(html).toContain("Active Vouchers");
    expect(html).toContain("Total Vouchers Sold");
    expect(html).toContain("Total Money Collected");
    expect(html).toContain("Remaining Balance");
  });

  it("renders offers table with status filters and recent activity", () => {
    const html = renderToStaticMarkup(<VouchersDashboardView />);

    expect(html).toContain("Your Voucher Offers");
    expect(html).toContain("Royal Gift Voucher");
    expect(html).toContain("Recent Voucher Activity");
  });
});
