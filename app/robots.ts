import type { MetadataRoute } from "next";
import { getDefaultAppUrl } from "@/lib/domainConfig";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getDefaultAppUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/sign-in", "/sign-up"],
        disallow: [
          "/api/",
          "/dashboard",
          "/orders",
          "/kds",
          "/settings",
          "/organization",
          "/inventory",
          "/reports",
          "/customers",
          "/cashier",
          "/captain",
          "/workstation",
          "/onboarding",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
