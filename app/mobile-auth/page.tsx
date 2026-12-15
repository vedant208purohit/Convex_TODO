"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth, useClerk, useSignIn } from "@clerk/nextjs";

/**
 * Sign-in handoff for the native app's in-app browser.
 *
 * defx-pos-mobile asks POST /api/auth/mobile-sign-in-token for a single-use
 * Clerk sign-in token, then opens /mobile-auth?ticket=…&uid=…&redirect=/settings…
 * This page signs the browser in with that ticket and forwards to `redirect`,
 * so a user already signed in to the app never sees a second login.
 */

// Only same-origin paths: blocks open redirects such as //evil.com or https://…
function safeRedirectPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return "/dashboard";
  }
  return raw;
}

function MobileAuthHandoff() {
  const params = useSearchParams();
  const ticket = params.get("ticket");
  const expectedUserId = params.get("uid");
  const redirect = safeRedirectPath(params.get("redirect"));

  const { isLoaded: authLoaded, isSignedIn, userId } = useAuth();
  const { isLoaded: signInLoaded, signIn, setActive } = useSignIn();
  const clerk = useClerk();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!authLoaded || !signInLoaded || started.current) return;
    started.current = true;

    const go = (path: string) => window.location.replace(path);
    const fallbackToSignIn = () => {
      setFailed(true);
      go(`/sign-in?redirect_url=${encodeURIComponent(redirect)}`);
    };

    const run = async () => {
      // Already signed in here as the same user: nothing to do.
      if (isSignedIn && (!expectedUserId || userId === expectedUserId)) {
        go(redirect);
        return;
      }

      if (!ticket) {
        fallbackToSignIn();
        return;
      }

      // Signed in here as someone else (the app switched accounts): sign out,
      // then come back to this same URL. The ticket is still unused.
      if (isSignedIn) {
        await clerk.signOut({ redirectUrl: window.location.href });
        return;
      }

      try {
        const attempt = await signIn.create({ strategy: "ticket", ticket });
        if (attempt.status === "complete" && attempt.createdSessionId) {
          await setActive({ session: attempt.createdSessionId });
          go(redirect);
          return;
        }
        fallbackToSignIn();
      } catch (error) {
        console.warn("Mobile sign-in handoff failed", error);
        fallbackToSignIn();
      }
    };

    void run();
  }, [
    authLoaded,
    signInLoaded,
    isSignedIn,
    userId,
    expectedUserId,
    ticket,
    redirect,
    signIn,
    setActive,
    clerk,
  ]);

  return <HandoffStatus label={failed ? "Redirecting to sign in…" : "Opening your workspace…"} />;
}

function HandoffStatus({ label }: { label: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-white">
      <div className="flex flex-col items-center gap-3 text-sm text-stone-600">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-stone-300 border-t-stone-900" />
        <span>{label}</span>
      </div>
    </main>
  );
}

export default function MobileAuthPage() {
  return (
    <Suspense fallback={<HandoffStatus label="Opening your workspace…" />}>
      <MobileAuthHandoff />
    </Suspense>
  );
}
