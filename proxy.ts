import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { validateRedirectUrl } from "./lib/domainConfig";

const isPublicRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/login(.*)",
  "/api/printers(.*)",
  "/api/places(.*)",
  // Authenticates itself (cookie or Bearer) and returns JSON 401s for native clients.
  "/api/auth/resolve-store(.*)",
  "/api/store/provision(.*)",
  "/api/auth/mobile-sign-in-token(.*)",
  // Signs the in-app browser in with a single-use ticket from the mobile app.
  "/mobile-auth(.*)",
  "/api/payments/razorpay/webhook(.*)",
  "/api/marketplace/razorpay/webhook(.*)",
]);

const clerkHandler = clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

function getJwtKid(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2 || !parts[0]) return null;
    const base64 = parts[0].replace(/-/g, "+").replace(/_/g, "/");
    const jsonStr = atob(base64);
    const parsed = JSON.parse(jsonStr);
    return typeof parsed.kid === "string" ? parsed.kid : null;
  } catch {
    return null;
  }
}

// Configurable Clerk instance key ID prefixes
const defaultKidPrefix = process.env.DEFAULT_CLERK_KID_PREFIX;
const masterKidPrefix = process.env.MASTER_CLERK_KID_PREFIX;

export default async function middleware(req: NextRequest, event: NextFetchEvent) {
  const sessionCookie = req.cookies.get("__session")?.value;

  // Fast single-hop redirect for unauthenticated root requests to avoid / -> /dashboard -> /sign-in chain
  if (
    req.nextUrl.pathname === "/" &&
    !sessionCookie &&
    !req.nextUrl.searchParams.has("__clerk_handshake") &&
    !req.nextUrl.searchParams.has("__clerk_ticket") &&
    !req.nextUrl.searchParams.has("__clerk_status")
  ) {
    const signInUrl = new URL("/sign-in", req.nextUrl.origin);
    signInUrl.searchParams.set("redirect_url", "/dashboard");
    return NextResponse.redirect(signInUrl);
  }

  // Strictly validate redirect_url on auth routes against same-environment allowed origins
  const isAuthPageRoute =
    req.nextUrl.pathname === "/sign-in" ||
    req.nextUrl.pathname.startsWith("/sign-in/") ||
    req.nextUrl.pathname === "/sign-up" ||
    req.nextUrl.pathname.startsWith("/sign-up/");

  if (isAuthPageRoute && req.nextUrl.searchParams.has("redirect_url")) {
    const rawRedirectUrl = req.nextUrl.searchParams.get("redirect_url");
    const validation = validateRedirectUrl(rawRedirectUrl, {
      url: req.url,
      origin: req.nextUrl.origin,
      fallbackPath: "/dashboard",
    });
    if (!validation.valid) {
      const cleanUrl = new URL(req.nextUrl.pathname, req.nextUrl.origin);
      req.nextUrl.searchParams.forEach((value, key) => {
        if (key !== "redirect_url") {
          cleanUrl.searchParams.append(key, value);
        }
      });
      return NextResponse.redirect(cleanUrl);
    }
  }

  let isMismatched = false;

  if (sessionCookie) {
    const kid = getJwtKid(sessionCookie);
      const isDev = process.env.NODE_ENV !== "production";
      if (kid) {
        if (masterKidPrefix && kid.startsWith(masterKidPrefix)) {
          isMismatched = true;
        } else if (defaultKidPrefix && !kid.startsWith(defaultKidPrefix)) {
          isMismatched = true;
        } else if (isDev && (kid.startsWith("ins_3I5NHL8") || !kid.startsWith("ins_38xvc79"))) {
          isMismatched = true;
        }
      }
    }

    if (isMismatched) {
      // Strip foreign Clerk A session cookie before clerkMiddleware sees it to prevent Handshake crash
      const nextHeaders = new Headers(req.headers);
      const cookieHeader = req.headers.get("cookie") || "";
      const filteredCookies = cookieHeader
        .split(";")
        .map((c) => c.trim())
        .filter((c) => !c.startsWith("__session=") && !c.startsWith("__client_uat="))
        .join("; ");

      if (filteredCookies) {
        nextHeaders.set("cookie", filteredCookies);
      } else {
        nextHeaders.delete("cookie");
      }

      const cleanReq = new NextRequest(req.url, {
        headers: nextHeaders,
        method: req.method,
      });

      try {
        const rawRes = await clerkHandler(cleanReq, event);
        const res = rawRes instanceof NextResponse ? rawRes : NextResponse.next();
        res.cookies.delete("__session");
        res.cookies.delete("__client_uat");
        return res;
      } catch {
        const res = NextResponse.redirect(new URL("/sign-in", req.url));
        res.cookies.delete("__session");
        res.cookies.delete("__client_uat");
        return res;
      }
    }

    try {
      return await clerkHandler(req, event);
    } catch (error: any) {
      if (error?.message?.includes("Handshake token verification failed") || error?.message?.includes("jwk-kid-mismatch")) {
        const res = NextResponse.redirect(new URL("/sign-in", req.url));
        res.cookies.delete("__session");
        res.cookies.delete("__client_uat");
        return res;
      }
      throw error;
    }
  }

  export const config = {
    matcher: [
      "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|json|txt|xml|webp|png|jpg|jpeg|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
      "/(api|trpc)(.*)",
    ],
  };

