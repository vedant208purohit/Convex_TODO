import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mockPathname = vi.fn(() => "/superadmin/deployments");
const mockAuthState = vi.fn(() => ({
  isLoaded: true,
  isSignedIn: true,
  userId: "user_super_1",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("next/dynamic", () => ({
  default: () => {
    const MockAutoPrinter = () => {
      throw new Error("GlobalOrderAutoPrinter should not mount on /superadmin or without ConvexProvider");
    };
    return MockAutoPrinter;
  },
}));

vi.mock("@clerk/nextjs", () => ({
  ClerkProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="clerk-provider">{children}</div>
  ),
  useAuth: () => mockAuthState(),
  useClerk: () => ({ signOut: vi.fn() }),
  SignedIn: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SignedOut: () => null,
  RedirectToSignIn: () => null,
}));

vi.mock("convex/react-clerk", () => ({
  ConvexProviderWithClerk: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="convex-provider-with-clerk">{children}</div>
  ),
}));

vi.mock("./SuperadminDeploymentsClient", () => ({
  default: () => <div data-testid="superadmin-deployments-client">Superadmin Deployments</div>,
}));

import AppProviders from "../../AppProviders";
import SuperadminDeploymentsPage from "./page";
import { ConvexProviderAvailableContext } from "../../ConvexClientProvider";

describe("Phase 9Q — Superadmin Provider Hierarchy Regression Tests", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.NEXT_PUBLIC_CONVEX_URL;
    mockPathname.mockReturnValue("/superadmin/deployments");
    mockAuthState.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: "user_super_1",
    });
  });

  afterEach(() => {
    process.env = { ...prevEnv };
  });

  it("1. Renders /superadmin/deployments without NEXT_PUBLIC_CONVEX_URL or child-store resolution and without mounting GlobalOrderAutoPrinter", () => {
    const html = renderToStaticMarkup(
      <AppProviders>
        <SuperadminDeploymentsPage />
      </AppProviders>
    );

    expect(html).toContain('data-testid="clerk-provider"');
    expect(html).toContain('data-testid="superadmin-deployments-client"');
  });

  it("2. Renders /superadmin/deployments safely even when Clerk is still loading (!isLoaded) and convex is null", () => {
    mockAuthState.mockReturnValue({
      isLoaded: false,
      isSignedIn: false,
      userId: "",
    });

    const html = renderToStaticMarkup(
      <AppProviders>
        <SuperadminDeploymentsPage />
      </AppProviders>
    );

    expect(html).toContain('data-testid="superadmin-deployments-client"');
  });

  it("3. Does not mount GlobalOrderAutoPrinter on storefront routes when signed out and convex is null", () => {
    mockPathname.mockReturnValue("/");
    mockAuthState.mockReturnValue({
      isLoaded: true,
      isSignedIn: false,
      userId: "",
    });

    const html = renderToStaticMarkup(
      <AppProviders>
        <div data-testid="storefront-public">Public Storefront</div>
      </AppProviders>
    );

    expect(html).toContain('data-testid="storefront-public"');
  });

  it("4. ConvexProviderAvailableContext defaults to false outside ConvexProviderWithClerk", () => {
    let observed = true;
    function Probe() {
      observed = React.useContext(ConvexProviderAvailableContext);
      return null;
    }
    renderToStaticMarkup(<Probe />);
    expect(observed).toBe(false);
  });
});
