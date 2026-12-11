import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://dev-default.get-prest.com";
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
