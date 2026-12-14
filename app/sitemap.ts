import type { MetadataRoute } from "next";
import { getDefaultAppUrl } from "@/lib/domainConfig";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getDefaultAppUrl();
  return [
    {
      url: `${baseUrl}/sign-in`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${baseUrl}/sign-up`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];
}
