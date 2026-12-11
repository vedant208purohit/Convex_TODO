import type { Metadata } from "next";
import { Inter, EB_Garamond } from "next/font/google";
import "./globals.css";
import AppProviders from "./AppProviders";
import DeferredIconFont from "./components/DeferredIconFont";
import { getDefaultAppUrl } from "@/lib/domainConfig";

const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const ebGaramond = EB_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-eb-garamond",
  display: "swap",
});

const siteUrl = getDefaultAppUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "PREST POS — Restaurant Store Application",
    template: "%s | PREST POS",
  },
  description:
    "PREST POS is a cloud restaurant point-of-sale, kitchen display, order management, and store operations platform.",
  openGraph: {
    type: "website",
    title: "PREST POS — Restaurant Store Application",
    description:
      "Sign in to access your restaurant workspace, POS tools, kitchen display, and store operations.",
    siteName: "PREST POS",
  },
  twitter: {
    card: "summary",
    title: "PREST POS — Restaurant Store Application",
    description:
      "Sign in to access your restaurant workspace, POS tools, kitchen display, and store operations.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${ebGaramond.variable}`}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning className="font-sans antialiased text-[#1c1b1b] bg-[#fdf8f7]">
        <DeferredIconFont />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
