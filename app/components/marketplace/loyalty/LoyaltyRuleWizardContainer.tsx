"use client";

import React from "react";
import { useSearchParams } from "next/navigation";
import { LoyaltyWizardProvider } from "./LoyaltyWizardContext";
import { LoyaltyRuleStep1View } from "./LoyaltyRuleStep1View";
import { LoyaltyRuleStep2View } from "./LoyaltyRuleStep2View";
import { LoyaltyRuleStep3View } from "./LoyaltyRuleStep3View";
import { LoyaltyRuleStep4View } from "./LoyaltyRuleStep4View";
import { LoyaltyRuleStep5View } from "./LoyaltyRuleStep5View";
import { LoyaltyRuleStep6View } from "./LoyaltyRuleStep6View";

function LoyaltyRuleWizardContent() {
  const searchParams = useSearchParams();
  const stepParam = searchParams.get("step");
  const step = stepParam ? parseInt(stepParam, 10) : 1;

  if (step === 2) {
    return <LoyaltyRuleStep2View />;
  }

  if (step === 3) {
    return <LoyaltyRuleStep3View />;
  }

  if (step === 4) {
    return <LoyaltyRuleStep4View />;
  }

  if (step === 5) {
    return <LoyaltyRuleStep5View />;
  }

  if (step === 6) {
    return <LoyaltyRuleStep6View />;
  }

  // Default to Step 1
  return <LoyaltyRuleStep1View />;
}

export function LoyaltyRuleWizardContainer() {
  return (
    <LoyaltyWizardProvider>
      <LoyaltyRuleWizardContent />
    </LoyaltyWizardProvider>
  );
}
