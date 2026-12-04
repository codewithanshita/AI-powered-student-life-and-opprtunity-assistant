import { useMemo, useState } from "react";
import { studentApi } from "./studentApi";
import type { ApplicationStatus, Opportunity, Scholarship } from "./types";
import { DateLabel, EmptyState, LoadingRows, SectionCard, SectionError } from "./components";

type CatalogRecord = Opportunity | Scholarship;
type CatalogKind = "opportunities" | "scholarships";
type StatusFilter = "All statuses" | ApplicationStatus;

const applicationStatuses: ApplicationStatus[] = ["Interested", "Applied", "Shortlisted", "Rejected", "Selected"];

interface CatalogSectionProps {
  kind: CatalogKind;
  items: CatalogRecord[];
  loading: boolean;
  isDemo?: boolean;
  error?: string;
  onChanged: () => Promise<void>;
}

function isScholarship(item: CatalogRecord): item is Scholarship {
  return "name" in item;
}

function organizationName(item: CatalogRecord): string {
  return isScholarship(item) ? item.provider || "Scholarship provider" : item.source || "Opportunity provider";
}

export default function CatalogSection({ kind, items, loading, isDemo = false, error, onChanged }: CatalogSectionProps) {
  const isScholarshipSection = kind === "scholarships";
  const [typeFilter, setTypeFilter] = useState("All types");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All statuses");
  const [savedOnly, setSavedOnly] = useState(false);
  const [upcomingOnly, setUpcomingOnly] = useState(false);
  const [updating, setUpdating] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [actionError, setActionError] = useState("");
  const now = Date.now();
  const types = useMemo(() => Array.from(new Set(items.filter((item): item is Opportunity => !isScholarship(item)).map((item) => item.category).filter((value): value is string => Boolean(value)))), [items]);

  const filtered = useMemo(() => items.filter((item) => {
    if (!isScholarshipSection && typeFilter !== "All types" && (item as Opportunity).category !== typeFilter) return false;
    if (statusFilter !== "All statuses" && item.application_status !== statusFilter) return false;
    if (savedOnly && !item.saved) return false;
    if (upcomingOnly && (!item.deadline || new Date(item.deadline).getTime() < now)) return false;
    return true;
  }).sort((a, b) => new Date(a.deadline || "").getTime() - new Date(b.deadline || "").getTime()), [items, isScholarshipSection, typeFilter, statusFilter, savedOnly, upcomingOnly, now]);

  async function update(item: CatalogRecord, patch: { saved?: boolean; application_status?: ApplicationStatus | null }) {
    setUpdating(item.id);
    setFeedback("");
    setActionError("");
    try {
      if (isScholarshipSection) await studentApi.updateScholarshipTracking(item.id, patch);
      else await studentApi.updateOpportunityTracking(item.id, patch);
      await onChanged();
      setFeedback(patch.saved === false ? "Removed from your saved list." : patch.saved === true ? "Saved to your list." : "Application progress updated.");
    } catch (requestError) {
      setActionError(requestError instanceof Error ? requestError.message : "Could not update this item. Please try again.");
    } finally {
      setUpdating(null);
    }
  }

  return (
    <SectionCard
      title={isScholarshipSection ? "Scholarship opportunities" : "Internships, jobs & more"}
      subtitle={isScholarshipSection
        ? `Funding options to support your studies.${isDemo ? " Development sample data only; no official scholarship or government-scheme feed is connected." : ""}`
        : "Explore student opportunities. Catalog examples are provided in development mode; no live feed is connected."}
      action={<span className="count-label">{filtered.length} shown · {items.filter((item) => item.saved).length} saved</span>}
    >
      {feedback && <div className="manager-feedback" role="status">✓ {feedback}</div>}
      {actionError && <div className="manager-error" role="alert">{actionError}</div>}
      {error && <SectionError message={error} />}

      <div className="catalog-toolbar">
        {!isScholarshipSection && (
          <label className="catalog-filter"><span>Type</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option>All types</option>{types.map((type) => <option key={type}>{type}</option>)}</select></label>
        )}
        <label className="catalog-filter"><span>Application</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}><option>All statuses</option>{applicationStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        <label className="catalog-check"><input type="checkbox" checked={savedOnly} onChange={(event) => setSavedOnly(event.target.checked)} /> Saved only</label>
        <label className="catalog-check"><input type="checkbox" checked={upcomingOnly} onChange={(event) => setUpcomingOnly(event.target.checked)} /> Upcoming deadlines</label>
      </div>

      {loading && items.length === 0 ? <LoadingRows count={3} /> : error && items.length === 0 ? null : filtered.length === 0 ? (
        <EmptyState title={savedOnly ? "Nothing saved here yet" : upcomingOnly ? "No upcoming deadlines" : "No matching opportunities"} message={savedOnly ? "Save an item to keep it close and track your application." : "Try changing the filters or check back when more opportunities are available."} />
      ) : (
        <div className="catalog-grid">
          {filtered.map((item) => {
            const scholarship = isScholarship(item);
            const title = scholarship ? item.name : item.title;
            const href = item.link && /^https?:\/\//i.test(item.link) ? item.link : undefined;
            return (
              <article className="catalog-card" key={`${kind}-${item.id}`}>
                <div className="catalog-card-top">
                  <span className={`catalog-type${scholarship ? " scholarship-type" : ""}`}>{scholarship ? "Scholarship" : item.category || "Opportunity"}</span>
                  {item.saved && <span className="saved-indicator">♥ Saved</span>}
                </div>
                <h3>{title}</h3>
                <div className="catalog-organization">{organizationName(item)}</div>
                {item.description && <p className="catalog-description">{item.description}</p>}
                {!scholarship && item.eligibility && <p className="catalog-detail"><strong>Eligibility</strong> {item.eligibility}</p>}
                {!scholarship && item.location && <p className="catalog-detail"><strong>Location</strong> {item.location}</p>}
                {scholarship && item.eligibility && <p className="catalog-detail"><strong>Eligibility</strong> {item.eligibility}</p>}
                <div className="catalog-card-meta">
                  {scholarship && <strong className="catalog-amount">{item.amount || "Amount varies"}</strong>}
                  <DateLabel value={item.deadline} prefix="Deadline" />
                </div>
                <div className="catalog-card-controls">
                  <label className="catalog-status-control"><span>Status</span><select aria-label={`${title} application status`} value={item.application_status || ""} disabled={updating === item.id} onChange={(event) => void update(item, { application_status: event.target.value ? event.target.value as ApplicationStatus : null })}><option value="">Not started</option>{applicationStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
                  <div className="catalog-card-actions">
                    {href && <a className="catalog-link" href={href} target="_blank" rel="noreferrer">Apply / details ↗</a>}
                    <button className={`save-button${item.saved ? " is-saved" : ""}`} type="button" disabled={updating === item.id} onClick={() => void update(item, { saved: !item.saved })} aria-label={`${item.saved ? "Remove" : "Save"} ${title}`}>
                      {updating === item.id ? "Saving…" : item.saved ? "♥ Saved · Remove" : "♡ Save"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
