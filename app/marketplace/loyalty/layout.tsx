"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

export default function LoyaltyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const catalogData = useQuery(api.marketplace.listCatalog, {});

  const loyaltyApp = catalogData?.apps?.find(
    (app) => app.slug === "prest-loyalty-rewards"
  );
  const isLoaded = catalogData !== undefined;
  const isInstalled = Boolean(loyaltyApp?.isInstalled);

  useEffect(() => {
    if (isLoaded && !isInstalled) {
      router.replace("/marketplace");
    }
  }, [isLoaded, isInstalled, router]);

  if (!isLoaded || !isInstalled) {
    return null;
  }

  return <>{children}</>;
}
