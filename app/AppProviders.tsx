"use client";

import { ClerkProvider } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import ConvexClientProvider, { useConvexProviderAvailable } from "./ConvexClientProvider";
import { ReactNode } from "react";

const GlobalOrderAutoPrinter = dynamic(
  () => import("./components/GlobalOrderAutoPrinter"),
  { ssr: false }
);

function SafeGlobalOrderAutoPrinter({ disabled }: { disabled: boolean }) {
  const hasConvexProvider = useConvexProviderAvailable();
  if (disabled || !hasConvexProvider) {
    return null;
  }
  return <GlobalOrderAutoPrinter />;
}

export default function AppProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAuthRoute =
    pathname === "/sign-in" ||
    pathname?.startsWith("/sign-in/") ||
    pathname === "/sign-up" ||
    pathname?.startsWith("/sign-up/") ||
    pathname === "/login" ||
    pathname?.startsWith("/login/");
  const isSuperadminPath =
    pathname === "/superadmin" || pathname?.startsWith("/superadmin/");

  const signInUrl = process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL || "/sign-in";
  const signUpUrl = process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL || "/sign-up";
  const signInFallbackRedirectUrl =
    process.env.NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL &&
    process.env.NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL !== "/"
      ? process.env.NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL
      : "/onboarding";
  const signUpFallbackRedirectUrl =
    process.env.NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL &&
    process.env.NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL !== "/"
      ? process.env.NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL
      : "/onboarding";

  return (
    <ClerkProvider
      signInUrl={signInUrl}
      signUpUrl={signUpUrl}
      signInFallbackRedirectUrl={signInFallbackRedirectUrl}
      signUpFallbackRedirectUrl={signUpFallbackRedirectUrl}
      afterSignOutUrl={signInUrl}
    >
      <ConvexClientProvider>
        <SafeGlobalOrderAutoPrinter disabled={Boolean(isAuthRoute || isSuperadminPath)} />
        {children}
      </ConvexClientProvider>
    </ClerkProvider>
  );
}
