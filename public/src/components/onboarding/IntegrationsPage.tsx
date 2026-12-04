import React, { useState, useCallback } from "react";
import { studentApi } from "../../../studentApi";
import type { StudentProfile } from "../../../types";
import { OnboardingPage } from "./OnboardingPage";
import { StudentProfileSetup } from "./StudentProfileSetup";
import { PlatformSelection } from "./PlatformSelection";
import { PlatformSetup } from "./PlatformSetup";

interface IntegrationsPageProps {
  initialProfile?: StudentProfile;
  onComplete: () => void;
}

const onboardingSteps = [
  { key: "profile", title: "Student Profile", component: StudentProfileSetup },
  { key: "platforms", title: "Platform Selection", component: PlatformSelection },
  { key: "setup", title: "Platform Setup", component: PlatformSetup },
  { key: "complete", title: "Completion", component: OnboardingPage }
];

export function IntegrationsPage({ initialProfile, onComplete }: IntegrationsPageProps) {
  const [step, setStep] = React.useState("profile");
  const [profileData, setProfileData] = React.useState({
    name: initialProfile?.name || "",
  });
  const [selectedPlatforms, setSelectedPlatforms] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  const handleProfileSave = async (name: string) => {
    setProfileData({ name });
    setStep("platforms");
  };

  const handlePlatformSelect = (selected: string[]) => {
    setSelectedPlatforms(selected);
    setStep("setup");
  };

  const handleConnect = async (platform: string) => {
    const integrations = await studentApi.getIntegrations();
    const existing = integrations.find(
      (i) => i.platform === platform && i.status === "connected"
    );
    if (existing) {
      setSelectedPlatforms((p) => [...p, platform]);
      setStep("setup");
      return;
    }
    if (["Gmail", "Google Classroom", "Google Calendar"].includes(platform)) {
      setStep("setup");
      return;
    }
    setSelectedPlatforms((p) => [...p, platform]);
    setStep("setup");
  };

  const handleComplete = () => {
    if (!selectedPlatforms.length) return;
    onComplete();
  };

  const currentStep = onboardingSteps.find((s) => s.key === step);

  return (
    <div className="onboarding-screen">
      <section className="onboarding-container">
        <h1 className="onboarding-title">Orbit Onboarding</h1>
        <p className="onboarding-subtitle">Complete your setup to get started</p>

        <div className="onboarding-steps">
          {onboardingSteps.map((s) => (
            <div
              key={s.key}
              className={`onboarding-step ${step === s.key ? "active" : ""}`}
            >
              <span className="step-number">{onboardingSteps.indexOf(s) + 1}</span>
              <span className="step-title">{s.title}</span>
            </div>
          ))}
        </div>

        {step === "profile" ? (
          <StudentProfileSetup
            initialProfile={initialProfile}
            onSave={(profile) => {
              setProfileData({ name: profile.name || "" });
              setStep("platforms");
            }}
            onContinue={() => setStep("platforms")}
          />
        ) : step === "platforms"
          ? <PlatformSelection
              initiallySelected={selectedPlatforms}
              onSelectChange={setSelectedPlatforms}
              onContinue={() => setStep("setup")}
              onBack={() => setStep("profile")}
            />
          : step === "setup"
          ? <PlatformSetup
              selectedPlatforms={selectedPlatforms}
              onConnect={(platform) => {
                setSelectedPlatforms((p) => [...p, platform]);
                setStep("setup");
              }}
              onBack={() => setStep("platforms")}
              onComplete={handleComplete}
            />
          : <OnboardingPage studentName={profileData.name} />}
      </section>

    </div>
  );
}
