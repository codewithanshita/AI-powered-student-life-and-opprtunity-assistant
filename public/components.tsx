import type { ReactNode } from "react";

interface SectionCardProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SectionCard({ title, subtitle, action, children, className = "" }: SectionCardProps) {
  return (
    <section className={`panel ${className}`}>
      <header className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

interface MetricCardProps {
  label: string;
  value: number | string;
  detail: string;
  icon: string;
  tone: "violet" | "blue" | "amber" | "green";
}

export function MetricCard({ label, value, detail, icon, tone }: MetricCardProps) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`} aria-hidden="true">{icon}</div>
      <div className="metric-copy">
        <span className="metric-label">{label}</span>
        <strong>{value}</strong>
        <span className="metric-detail">{detail}</span>
      </div>
    </article>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">✦</span>
      <strong>{title}</strong>
      <p>{message}</p>
    </div>
  );
}

export function SectionError({ message }: { message: string }) {
  return <div className="section-error" role="status">{message}</div>;
}

export function LoadingRows({ count = 3 }: { count?: number }) {
  return (
    <div className="loading-rows" aria-label="Loading section" role="status">
      {Array.from({ length: count }, (_, index) => <span className="skeleton-row" key={index} />)}
      <span className="sr-only">Loading data…</span>
    </div>
  );
}

export function DateLabel({ value, prefix = "Due" }: { value?: string | null; prefix?: string }) {
  if (!value) return <span className="muted">Date to be announced</span>;
  const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return <span className="muted">Date to be announced</span>;
  return <span className="date-label">{prefix} {new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date)}</span>;
}

export function PriorityPill({ priority }: { priority?: string | null }) {
  const normalized = (priority || "Normal").toLowerCase();
  return <span className={`priority-pill ${normalized}`}>{priority || "Normal"}</span>;
}
