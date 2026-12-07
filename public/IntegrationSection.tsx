import { useEffect, useState } from "react";
import { studentApi } from "./studentApi";
import type { EmailMessage, Integration } from "./types";
import { SectionCard, SectionError } from "./components";

const platforms = [
  "Gmail",
  "Google account",
  "Google Calendar",
  "Google Classroom",
  "GitHub",
  "LinkedIn",
  "WhatsApp",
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
  const [emails, setEmails] = useState<EmailMessage[]>([]);
  const [emailsLoading, setEmailsLoading] = useState(false);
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
      if (!active) return;
      setGmailStatus(status);
      if (status.connected) {
        setEmailsLoading(true);
        studentApi.fetchGmailEmails(5).then((list) => {
          if (active) setEmails(list);
        }).catch(() => {
          if (active) setEmails([]);
        }).finally(() => {
          if (active) setEmailsLoading(false);
        });
      }
    }).catch((requestError) => {
      if (active) setActionError(requestError instanceof Error ? requestError.message : "Gmail status could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  async function update(platform: string) {
    if (platform !== "Gmail") return;
    setBusyPlatform(platform);
    setMessage("");
    setActionError("");
    try {
      if (gmailStatus?.connected) {
        const result = await studentApi.disconnectGmail();
        setGmailStatus((current) => current ? { ...current, connected: false } : current);
        setEmails([]);
        setMessage(result.message);
      } else if (!gmailStatus?.configured) {
        setActionError("Gmail OAuth requires GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI on the backend.");
      } else {
        studentApi.startGmailConnect();
        return;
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
      subtitle="Manage your student tools. Gmail uses official read-only OAuth when configured on the backend."
      action={<span className="count-label">{connectedCount} connected</span>}
    >
      {message && <div className="manager-feedback" role="status">{message}</div>}
      {actionError && <div className="manager-error" role="alert">{actionError}</div>}
      {error && <SectionError message={error} />}
      {loading && items.length === 0 && !gmailStatus ? <div className="notification-empty">Loading integrations…</div> : (
        <div className="integration-grid">
          {platforms.map((platform) => {
            const integration = integrationByPlatform.get(platform);
            const isGmail = platform === "Gmail";
            const connected = isGmail
              ? gmailStatus?.connected === true
              : integration?.status === "connected";
            const gmailConfigured = gmailStatus?.configured === true;
            return (
              <article className="integration-card" key={platform}>
                <span className="integration-logo" aria-hidden="true">{platform.slice(0, 1).toUpperCase()}</span>
                <div className="integration-copy">
                  <strong>{platform}</strong>
                  <span>
                    {connected
                      ? integration?.platform_user_id || "Connected account"
                      : isGmail
                        ? gmailConfigured ? "Gmail read-only access" : "Configure Gmail OAuth in .env"
                        : "Coming soon"}
                  </span>
                </div>
                <span className={`integration-status${connected ? " connected" : ""}`}>
                  <span />
                  {connected ? "Connected" : isGmail ? (gmailConfigured ? "Ready to connect" : "Setup required") : "Coming soon"}
                </span>
                <button
                  className="integration-action"
                  type="button"
                  disabled={!isGmail || busyPlatform === platform || !gmailStatus}
                  onClick={() => void update(platform)}
                >
                  {busyPlatform === platform ? "Working…" : isGmail ? (connected ? "Disconnect" : "Connect") : "Coming soon"}
                </button>
              </article>
            );
          })}
        </div>
      )}

      {gmailStatus?.connected && (
        <div className="section-space">
          <strong>Recent Gmail messages</strong>
          {emailsLoading ? (
            <div className="notification-empty">Loading recent emails…</div>
          ) : emails.length === 0 ? (
            <div className="notification-empty">No recent emails found.</div>
          ) : (
            <div className="list-stack">
              {emails.map((email) => (
                <article className="feed-row" key={email.id}>
                  <span className="feed-dot" aria-hidden="true" />
                  <div className="row-main">
                    <strong>{email.subject || "(No subject)"}</strong>
                    <span>{email.from}{email.snippet ? ` · ${email.snippet}` : ""}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}
