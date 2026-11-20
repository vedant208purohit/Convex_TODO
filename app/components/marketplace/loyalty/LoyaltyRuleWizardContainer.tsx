"use client";

import React from "react";
import { useSearchParams } from "next/navigation";
import { LoyaltyWizardProvider } from "./LoyaltyWizardContext";
import { LoyaltyRuleStep1View } from "./LoyaltyRuleStep1View";
import { LoyaltyRuleStep2View } from "./LoyaltyRuleStep2View";
import { LoyaltyRuleStep3View } from "./LoyaltyRuleStep3View";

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
