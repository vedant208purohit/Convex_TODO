"use client";

import React from "react";
import { useSearchParams } from "next/navigation";
import { LoyaltyBurnWizardProvider } from "./LoyaltyBurnWizardContext";
import { LoyaltyBurnStep1View } from "./LoyaltyBurnStep1View";
import { LoyaltyBurnStep2View } from "./LoyaltyBurnStep2View";
import { LoyaltyBurnStep3View } from "./LoyaltyBurnStep3View";
import { LoyaltyBurnStep4View } from "./LoyaltyBurnStep4View";
import { LoyaltyBurnStep5View } from "./LoyaltyBurnStep5View";
import { LoyaltyBurnStep6View } from "./LoyaltyBurnStep6View";

function LoyaltyBurnWizardContent() {
  const searchParams = useSearchParams();
  const stepParam = searchParams.get("step");
  const step = stepParam ? parseInt(stepParam, 10) : 1;

  if (step === 2) return <LoyaltyBurnStep2View />;
  if (step === 3) return <LoyaltyBurnStep3View />;
  if (step === 4) return <LoyaltyBurnStep4View />;
  if (step === 5) return <LoyaltyBurnStep5View />;
  if (step === 6) return <LoyaltyBurnStep6View />;

  return <LoyaltyBurnStep1View />;
}

export function LoyaltyBurnWizardContainer() {
  return (
    <LoyaltyBurnWizardProvider>
      <LoyaltyBurnWizardContent />
    </LoyaltyBurnWizardProvider>
  );
}
