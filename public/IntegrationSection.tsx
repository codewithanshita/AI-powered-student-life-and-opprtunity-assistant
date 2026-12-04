import { useEffect, useState } from "react";
import { studentApi } from "./studentApi";
import type { Integration } from "./types";
import { SectionCard, SectionError } from "./components";

const platforms = [
  "Google account",
  "Gmail",
  "Google Calendar",
  "Google Classroom",
  "WhatsApp",
  "LinkedIn",
  "GitHub",
  "Instagram",
];

interface IntegrationSectionProps {
  items: Integration[];
  loading: boolean;
  error?: string;
  onChanged: () => Promise<void>;
}

export default function IntegrationSection({ items, loading, error, onChanged }: IntegrationSectionProps) {
  const [busyPlatform, setBusyPlatform] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [gmailStatus, setGmailStatus] = useState<{ connected: boolean; configured: boolean } | null>(null);
  const integrationByPlatform = new Map(items.map((item) => [item.platform, item]));
  const connectedCount = items.filter((item) => item.status === "connected").length + Number(gmailStatus?.connected === true);

  useEffect(() => {
    let active = true;
    const callbackResult = new URLSearchParams(window.location.search).get("gmail");
    if (callbackResult === "connected") setMessage("Gmail was connected successfully.");
    if (callbackResult === "cancelled") setMessage("Gmail connection was cancelled.");
    if (callbackResult === "error") setActionError("Gmail could not be connected. Check the OAuth configuration and try again.");
    if (callbackResult) {
      window.history.replaceState({}, "", window.location.pathname);
    }

    studentApi.getGmailStatus().then((status) => {
      if (active) setGmailStatus(status);
    }).catch((requestError) => {
      if (active) setActionError(requestError instanceof Error ? requestError.message : "Gmail status could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  async function update(platform: string, integration?: Integration) {
    setBusyPlatform(platform);
    setMessage("");
    setActionError("");
    try {
      if (platform === "Gmail") {
        if (gmailStatus?.connected) {
          const result = await studentApi.disconnectGmail();
          setGmailStatus((current) => current ? { ...current, connected: false } : current);
          setMessage(result.message);
        } else if (!gmailStatus?.configured) {
          setActionError("Gmail OAuth requires GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI on the backend.");
        } else {
          studentApi.startGmailConnect();
          return;
        }
      } else {
        const result = integration
          ? await studentApi.disconnectIntegration(platform)
          : await studentApi.connectIntegration(platform);
        setMessage(result.message);
      }
      await Promise.all([onChanged(), studentApi.getGmailStatus().then(setGmailStatus)]);
    } catch (requestError) {
      setActionError(requestError instanceof Error ? requestError.message : "The integration could not be updated.");
    } finally {
      setBusyPlatform(null);
    }
  }

  return (
    <SectionCard
      title="Connected apps"
      subtitle="Manage your student tools. Connections require each provider’s official OAuth approval."
      action={<span className="count-label">{connectedCount} connected</span>}
    >
      <p className="integration-notice">OAuth is not configured for these providers. A connection request will never be displayed as connected unless the provider flow actually succeeds.</p>
      {message && <div className="manager-feedback" role="status">{message}</div>}
      {actionError && <div className="manager-error" role="alert">{actionError}</div>}
      {error && <SectionError message={error} />}
      {loading && items.length === 0 ? <div className="notification-empty">Loading integrations…</div> : (
        <div className="integration-grid">
          {platforms.map((platform) => {
            const integration = integrationByPlatform.get(platform);
            const isGmail = platform === "Gmail";
            const connected = isGmail
              ? gmailStatus?.connected === true
              : integration?.status === "connected";
            const pending = Boolean(integration && !connected);
            const gmailConfigured = gmailStatus?.configured === true;
            return (
              <article className="integration-card" key={platform}>
                <span className="integration-logo" aria-hidden="true">{platform.slice(0, 1).toUpperCase()}</span>
                <div className="integration-copy"><strong>{platform}</strong><span>{connected ? integration?.platform_user_id || "Connected account" : isGmail ? gmailConfigured ? "Gmail read-only access" : "Configure Gmail OAuth on the server" : pending ? "Official OAuth approval required" : "Not connected"}</span></div>
                <span className={`integration-status${connected ? " connected" : ""}`}><span />{connected ? "Connected" : isGmail ? gmailConfigured ? "Ready to connect" : "Setup required" : pending ? "OAuth required" : "Not connected"}</span>
                <button className="integration-action" type="button" disabled={busyPlatform === platform || (isGmail && !gmailStatus)} onClick={() => void update(platform, integration)}>
                  {busyPlatform === platform ? "Working…" : isGmail ? connected ? "Disconnect" : "Connect" : pending || connected ? "Remove" : "Connect"}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
