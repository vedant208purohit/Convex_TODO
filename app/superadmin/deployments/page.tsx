import { SignedIn, SignedOut, RedirectToSignIn } from "@clerk/nextjs";
import SuperadminDeploymentsClient from "./SuperadminDeploymentsClient";

export default function SuperadminDeploymentsPage() {
  return (
    <>
      <SignedIn>
        <SuperadminDeploymentsClient />
      </SignedIn>
      <SignedOut>
        <RedirectToSignIn />
      </SignedOut>
    </>
  );
}
