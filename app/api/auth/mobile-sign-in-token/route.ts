import { NextResponse } from "next/server";
import { createClerkClient } from "@clerk/nextjs/server";
import { getRequestAuth } from "@/lib/clerkRequestAuth";
import { log } from "@/lib/logger";

/**
 * Lets the native app (defx-pos-mobile) open web pages such as /settings in an
 * in-app browser without a second login.
 *
 * The app calls this with `Authorization: Bearer <Clerk session token>`. We mint
 * a short-lived, single-use Clerk sign-in token for that same user, and the app
 * loads /mobile-auth?ticket=<token>&redirect=<path>, which signs the browser in
 * and forwards to the page.
 */

// One-time use; only needs to survive the hop from the app to /mobile-auth.
const TICKET_TTL_SECONDS = 120;

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestAuth = await getRequestAuth(request);
  if (!requestAuth) {
    return NextResponse.json(
      { success: false, code: "UNAUTHORIZED", error: "Sign in first." },
      { status: 401 },
    );
  }

  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    console.error("CLERK_SECRET_KEY is not configured; cannot mint sign-in tokens.");
    return NextResponse.json(
      { success: false, code: "NOT_CONFIGURED", error: "Sign-in handoff is not configured." },
      { status: 500 },
    );
  }

  try {
    const clerk = createClerkClient({ secretKey });
    const signInToken = await clerk.signInTokens.createSignInToken({
      userId: requestAuth.userId,
      expiresInSeconds: TICKET_TTL_SECONDS,
    });
    return NextResponse.json(
      { success: true, ticket: signInToken.token, userId: requestAuth.userId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    log.warn("Could not create Clerk sign-in token", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { success: false, code: "TICKET_FAILED", error: "Could not start the web session." },
      { status: 502 },
    );
  }
}
