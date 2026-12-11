"use client";

import { ClerkProvider } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import ConvexClientProvider from "./ConvexClientProvider";
import { ReactNode } from "react";

const GlobalOrderAutoPrinter = dynamic(
  () => import("./components/GlobalOrderAutoPrinter"),
  { ssr: false }
);

export default function AppProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAuthRoute =
    pathname === "/sign-in" ||
    pathname?.startsWith("/sign-in/") ||
    pathname === "/sign-up" ||
    pathname?.startsWith("/sign-up/") ||
    pathname === "/login" ||
    pathname?.startsWith("/login/");

  return (
    <ClerkProvider>
      <ConvexClientProvider>
        {!isAuthRoute && <GlobalOrderAutoPrinter />}
        {children}
      </ConvexClientProvider>
    </ClerkProvider>
  );
}
