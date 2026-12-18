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

const mockConvexAuth = vi.fn(() => ({
  isAuthenticated: true,
  isLoading: false,
}));
const mockUseQuery = vi.fn();

vi.mock("convex/react", () => ({
  ConvexReactClient: class MockConvexClient {
    url: string;
    constructor(url: string) {
      this.url = url;
    }
  },
  useConvexAuth: () => mockConvexAuth(),
  useQuery: (...args: any[]) => mockUseQuery(...args),
  useMutation: () => vi.fn(),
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
        }}
      >
        <ConvexProviderAvailableContext.Provider value={false}>
          <OnboardingPage />
        </ConvexProviderAvailableContext.Provider>
      </StoreResolutionContext.Provider>
    );

    expect(html).not.toContain('data-testid="launch-checklist"');
  });

  it("3. Shows workspace loading state instead of Step 1 while activeOrg is loading after provisioning", () => {
    mockConvexAuth.mockReturnValue({ isAuthenticated: true, isLoading: false });
    mockUseQuery.mockReturnValue(undefined);

    const html = renderToStaticMarkup(
      <StoreResolutionContext.Provider
        value={{
          activeOrganization: { id: "org_1", slug: "rkbro", name: "RKBro" },
          availableStores: [{ id: "org_1", slug: "rkbro", name: "RKBro", role: "owner", status: "active" }],
          switchStore: async () => {},
          openStoreSelector: () => {},
          isSwitching: false,
        }}
      >
        <ConvexProviderAvailableContext.Provider value={true}>
          <OnboardingPage />
        </ConvexProviderAvailableContext.Provider>
      </StoreResolutionContext.Provider>
    );

    expect(html).toContain("Loading restaurant workspace...");
    expect(html).not.toContain("Organisation Name");
  });

  it("4. Renders Launch Checklist immediately when activeOrg is loaded and onboarding is incomplete", () => {
    mockConvexAuth.mockReturnValue({ isAuthenticated: true, isLoading: false });
    mockUseQuery.mockImplementation((_fn: any, args: any) => {
      if (args === "skip") return null;
      if (args && typeof args === "object" && "organizationId" in args) {
        return { userType: ["admin"], isOwner: true };
      }
      return [{ _id: "store_org_1", name: "RKBro", slug: "rkbro", onboardingCompleted: false }];
    });

    const html = renderToStaticMarkup(
      <StoreResolutionContext.Provider
        value={{
          activeOrganization: { id: "org_1", slug: "rkbro", name: "RKBro" },
          availableStores: [{ id: "org_1", slug: "rkbro", name: "RKBro", role: "owner", status: "active" }],
          switchStore: async () => {},
          openStoreSelector: () => {},
          isSwitching: false,
        }}
      >
        <ConvexProviderAvailableContext.Provider value={true}>
          <OnboardingPage />
        </ConvexProviderAvailableContext.Provider>
      </StoreResolutionContext.Provider>
    );

    expect(html).toContain('data-testid="launch-checklist"');
    expect(html).not.toContain("Organisation Name");
  });
});
