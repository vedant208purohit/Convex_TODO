import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mockPathname = vi.fn(() => "/onboarding");
const mockAuthState = vi.fn(() => ({
  isLoaded: true,
  isSignedIn: true,
  userId: "user_new_1",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("@clerk/nextjs", () => ({
  ClerkProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="clerk-provider">{children}</div>
  ),
  useAuth: () => mockAuthState(),
  useClerk: () => ({ signOut: vi.fn() }),
  useUser: () => ({ user: { id: "user_new_1", fullName: "New Owner" } }),
}));

vi.mock("convex/react", () => ({
  ConvexReactClient: class MockConvexClient {
    url: string;
    constructor(url: string) {
      this.url = url;
    }
  },
  useConvexAuth: () => {
    throw new Error("useConvexAuth must not be called when ConvexProviderWithClerk is absent");
  },
  useQuery: () => {
    throw new Error("useQuery must not be called when ConvexProviderWithClerk is absent");
  },
  useMutation: () => {
    throw new Error("useMutation must not be called when ConvexProviderWithClerk is absent");
  },
}));

vi.mock("convex/react-clerk", () => ({
  ConvexProviderWithClerk: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="convex-provider-with-clerk">{children}</div>
  ),
}));

vi.mock("./components/OnboardingLaunchChecklist", () => ({
  OnboardingLaunchChecklist: () => <div data-testid="launch-checklist" />,
}));

import {
  StoreResolutionContext,
  ConvexProviderAvailableContext,
} from "../ConvexClientProvider";
import OnboardingPage from "./page";

describe("Onboarding Provider & NO_STORE_ASSIGNED Regression Tests", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname.mockReturnValue("/onboarding");
    mockAuthState.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: "user_new_1",
    });
  });

  afterEach(() => {
    process.env = { ...prevEnv };
  });

  it("1. Renders /onboarding without ConvexProviderWithClerk or Convex hooks on dev when STORE_NOT_ASSIGNED", () => {
    delete process.env.NEXT_PUBLIC_CONVEX_URL;

    const html = renderToStaticMarkup(
      <StoreResolutionContext.Provider
        value={{
          activeOrganization: null,
          availableStores: [],
          switchStore: async () => {},
          openStoreSelector: () => {},
          isSwitching: false,
          initPhase: "no_active_memberships",
        }}
      >
        <ConvexProviderAvailableContext.Provider value={false}>
          <OnboardingPage />
        </ConvexProviderAvailableContext.Provider>
      </StoreResolutionContext.Provider>
    );

    expect(html).not.toContain("Initializing store database");
    expect(html).toContain("Organisation");
  });

  it("2. Does not render OnboardingLaunchChecklist when hasConvexProvider is false", () => {
    const html = renderToStaticMarkup(
      <StoreResolutionContext.Provider
        value={{
          activeOrganization: null,
          availableStores: [],
          switchStore: async () => {},
          openStoreSelector: () => {},
          isSwitching: false,
          initPhase: "no_active_memberships",
        }}
      >
        <ConvexProviderAvailableContext.Provider value={false}>
          <OnboardingPage />
        </ConvexProviderAvailableContext.Provider>
      </StoreResolutionContext.Provider>
    );

    expect(html).not.toContain('data-testid="launch-checklist"');
  });
});
