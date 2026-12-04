import React, { useState, useCallback } from "react";
import { studentApi } from "../../../studentApi";
import type { Integration } from "../../../types";

interface PlatformSetupProps {
  selectedPlatforms: string[];
  onConnect: (platform: string) => void;
  onBack: () => void;
  onComplete: () => void;
}

const PLATFORMS_WITH_SETUP = [
  "Gmail",
  "Google Classroom",
  "Google Calendar",
];

const platformSetupInfo: Record<string, string> = {
  Gmail: "Gmail OAuth requires GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI on the backend.",
  "Google Classroom": "Google Classroom OAuth requires scope: classroom.courses.readonly.",
  "Google Calendar": "Google Calendar OAuth requires scope: calendar.readonly.",
};

interface PlatformSetupState {
  busyPlatform: string | null;
  error: string | null;
}

export function PlatformSetup({ selectedPlatforms, onConnect, onBack, onComplete }: PlatformSetupProps) {
  const [state, setState] = useState<PlatformSetupState>({
    busyPlatform: null,
    error: null,
  });

  const handleConnect = useCallback(
    async (platform: string) => {
      setState((s) => ({ ...s, busyPlatform: platform, error: null }));
      try {
        // Check if platform is already connected by trying to get integrations
        const integrations = await studentApi.getIntegrations();
        const existing = integrations.find((i) => i.platform === platform && i.status === "connected");
        if (existing) {
          // Already connected, just close and continue
          setState((s) => ({ ...s, busyPlatform: null }));
          onConnect(platform);
          return;
        }
        // For platforms that require OAuth, show setup required status
        if (PLATFORMS_WITH_SETUP.includes(platform)) {
          setState((s) => ({ ...s, error: platformSetupInfo[platform] }));
          setState((s) => ({ ...s, busyPlatform: null }));
          return;
        }
        // For other platforms, show connection required
        onConnect(platform);
      } catch (err) {
        setState((s) => ({ ...s, error: err instanceof Error ? err.message : "Could not check integration status." }));
        setState((s) => ({ ...s, busyPlatform: null }));
      }
    },
    [onConnect]
  );

  const handleBack = () => {
    setState({ busyPlatform: null, error: null });
    onBack();
  };

  const handleComplete = () => {
    setState({ busyPlatform: null, error: null });
    onComplete();
  };

  const [connectedPlatforms, setConnectedPlatforms] = useState<string[]>([]);
  React.useEffect(() => {
    studentApi.getIntegrations().then((integrations) => {
      setConnectedPlatforms(selectedPlatforms.filter((p) => integrations.some((i) => i.platform === p && i.status === "connected")));
    }).catch(() => setConnectedPlatforms([]));
  }, [selectedPlatforms]);

  return (
    <div className="onboarding-screen">
      <section className="platform-setup">
        <h1 className="platform-setup-title">Platform Setup</h1>
        <p className="platform-setup-subtitle">
          Connect the platforms you selected during onboarding.
        </p>

        <div className="platform-setup-list">
          {selectedPlatforms.map((platform) => {
            const isConnected = connectedPlatforms.includes(platform);
            const setupInfo = platformSetupInfo[platform];
            const statusClass = isConnected ? "connected" : "not-connected";
            const statusText = isConnected ? "Connected" : "Not connected";

            return (
              <article key={platform} className="platform-setup-item">
                <span className="platform-setup-icon">{platform.slice(0, 2)}</span>
                <span className="platform-setup-name">{platform}</span>
                <span className={`platform-setup-status ${statusClass}`}>
                  {statusText}
                </span>
                {isConnected ? null : (
                  <div className="platform-setup-actions">
                    {platformSetupInfo[platform] ? (
                      <p className="platform-setup-instruction">{platformSetupInfo[platform]}</p>
                    ) : (
                      <button className="btn-small" onClick={() => handleConnect(platform)}>
                        Connect
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {state.error && <div className="manager-error" role="alert">{state.error}</div>}

        <div className="platform-setup-footer">
          <button className="btn-primary" onClick={handleBack}>Back</button>
          <button className="btn-primary" onClick={handleComplete} disabled={state.busyPlatform !== null}>
            {state.busyPlatform ? "Saving…" : "Complete"}
          </button>
        </div>
      </section>
    </div>
  );
}
