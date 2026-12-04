import { useState } from "react";
import { studentApi } from "./studentApi";
import type { StudentNotification } from "./types";
import { DateLabel } from "./components";

interface NotificationCenterProps {
  items: StudentNotification[];
  error?: string;
  onChanged: () => Promise<void>;
}

export default function NotificationCenter({ items, error, onChanged }: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const [updating, setUpdating] = useState<number | null>(null);
  const [actionError, setActionError] = useState("");
  const unreadCount = items.filter((item) => !item.read).length;

  async function markAsRead(id: number) {
    setUpdating(id);
    setActionError("");
    try {
      await studentApi.markNotificationRead(id);
      await onChanged();
    } catch (requestError) {
      setActionError(requestError instanceof Error ? requestError.message : "Could not update this notification.");
    } finally {
      setUpdating(null);
    }
  }

  return (
    <div className="notification-wrapper">
      <button
        className="icon-button notification-button"
        type="button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        onClick={() => { setOpen((value) => !value); setActionError(""); }}
      >
        ♧{unreadCount > 0 && <span className="notification-count">{unreadCount > 9 ? "9+" : unreadCount}</span>}
      </button>
      {open && (
        <section className="notification-panel" aria-label="Notifications">
          <header><div><strong>Notifications</strong><span>{unreadCount} unread</span></div><button type="button" aria-label="Close notifications" onClick={() => setOpen(false)}>×</button></header>
          {(error || actionError) && <div className="manager-error notification-error" role="alert">{actionError || error}</div>}
          {items.length === 0 ? <p className="notification-empty">You’re all caught up.</p> : (
            <div className="notification-list">
              {items.map((item) => (
                <article className={`notification-item${item.read ? " is-read" : ""}`} key={item.id}>
                  <div className="notification-copy">
                    <strong>{item.title}</strong>
                    <p>{item.message}</p>
                    <DateLabel value={item.created_at} prefix="" />
                  </div>
                  {!item.read && <button type="button" disabled={updating === item.id} onClick={() => void markAsRead(item.id)}>{updating === item.id ? "Saving…" : "Mark read"}</button>}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
