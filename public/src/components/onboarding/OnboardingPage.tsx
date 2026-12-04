import React from "react";

interface OnboardingPageProps {
  studentName?: string;
}

export function OnboardingPage({ studentName }: OnboardingPageProps) {
  return (
    <div className="onboarding-screen">
      <h1 className="welcome-heading">Welcome to Orbit</h1>
      <p className="welcome-subtitle">
        {studentName ? `Hello, ${studentName}!` : "Let's get you set up."}
      </p>
      <div className="onboarding-step">
        <h2>Step 1: Student Profile</h2>
        <p>Please complete your student profile to personalize your experience.</p>
        <button className="btn-primary">Continue</button>
      </div>
    </div>
  );
}