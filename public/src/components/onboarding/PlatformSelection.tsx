import React, { useState, useCallback } from "react";
import { studentApi } from "../../../studentApi";
import type { Integration } from "../../../types";

interface PlatformSelectionProps {
  initiallySelected?: string[];
  onSelectChange: (selectedPlatforms: string[]) => void;
  onContinue: () => void;
  onBack: () => void;
}

const SUPPORTED_PLATFORMS = [
  "Gmail",
  "Google Classroom",
  "Google Calendar",
  "GitHub",
  "LinkedIn",
  "Instagram",
  "WhatsApp",
];

// Platform descriptions and their connection status
const platformDescriptions: Record<string, string> = {
  Gmail: "Connect Gmail to import emails and notifications",
  "Google Classroom": "Connect Google Classroom to import assignments and notices",
  "Google Calendar": "Connect Google Calendar to import due dates and events",
  GitHub: "Connect GitHub to import repositories and contributions",
  LinkedIn: "Connect LinkedIn to import profile and experience",
  Instagram: "Connect Instagram (requires OAuth approval)",
  WhatsApp: "Connect WhatsApp (requires OAuth approval)",
};

interface PlatformSelectionState {
  selected: string[];
  busyPlatform: string | null;
  error: string | null;
}

export function PlatformSelection({
  initiallySelected = [],
  onSelectChange,
  onContinue,
  onBack,
}: PlatformSelectionProps) {
  const [state, setState] = useState<PlatformSelectionState>({
    selected: initiallySelected,
    busyPlatform: null,
    error: null,
  });

  const togglePlatform = useCallback(
    (platform: string) => {
      setState((prev) => {
        const isSelected = prev.selected.includes(platform);
        const newSelected = isSelected
          ? prev.selected.filter((p) => p !== platform)
          : [...prev.selected, platform];
        return {
          selected: newSelected,
          busyPlatform: null,
          error: null,
        };
      });
    },
    []
  );

  const handleContinue = async () => {
    setState((prev) => ({ ...prev, busyPlatform: "saving", error: null }));
    try {
      await onSelectChange(state.selected);
      onContinue();
    } catch (err) {
      setState((prev) => ({
        ...prev,
        error:
          err instanceof Error ? err.message : "Could not save platform selections.",
      }));
    } finally {
      setState((prev) => ({ ...prev, busyPlatform: null }));
    }
  };

  return (
    <div className="onboarding-screen">
      <section className="platform-selection">
        <h1 className="platform-title">Platform Selection</h1>
        <p className="platform-subtitle">
          Select the platforms you'd like to connect to Orbit.
        </p>

        <div className="platform-grid">
          {SUPPORTED_PLATFORMS.map((platform) => {
            const isSelected = state.selected.includes(platform);
            const description = platformDescriptions[platform];
            const statusClass = isSelected ? "selected" : "";
            const statusText = isSelected ? "Selected" : "Not selected";

            return (
              <article
                key={platform}
                className={`platform-card ${statusClass}`}
                onClick={() => togglePlatform(platform)}
                role="button"
                aria-checked={isSelected}
                aria-label={`${platform} ${isSelected ? "connected" : "not connected"}`}
              >
                <span className="platform-icon">{platform.slice(0, 2)}</span>
                <span className="platform-name">{platform}</span>
                <span className="platform-status">{statusText}</span>
              </article>
            );
          })}
        </div>

        {state.error && (
          <div className="manager-error" role="alert">{state.error}</div>
        )}

        <div className="platform-actions">
          <button className="btn-primary" onClick={onBack} disabled={state.busyPlatform !== null}>
            Back
          </button>
          <button className="btn-primary" onClick={handleContinue} disabled={state.busyPlatform !== null}>
            {state.busyPlatform ? "Saving…" : "Continue"}
          </button>
        </div>

        {state.selected.length > 0 && (
          <p className="selected-count">
            {state.selected.length} platform{state.selected.length === 1 ? "" : "s"} selected
          </p>
        )}
      </section>
    </div>
  );
}
