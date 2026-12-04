import { useCallback, useEffect, useMemo, useState } from "react";
import AuthPage from "./AuthPage";
import AiAssistantSection from "./AiAssistantSection";
import AiChatSection from "./AiChatSection";
import CatalogSection from "./CatalogSection";
import IntegrationSection from "./IntegrationSection";
import ManagementSection from "./ManagementSection";
import NotificationCenter from "./NotificationCenter";
import ProfileEditor from "./ProfileEditor";
import { ApiError, studentApi } from "./studentApi";
import { DateLabel, EmptyState, LoadingRows, MetricCard, SectionCard, SectionError } from "./components";
import type { DashboardData, DashboardFeedItem } from "./types";

const navigation = [
  { id: "overview", label: "Overview", icon: "◫" },
  { id: "assignments", label: "Assignments", icon: "▤" },
  { id: "tasks", label: "Tasks", icon: "✓" },
  { id: "ai-assistant", label: "AI Assistant", icon: "✦" },
  { id: "ai-chat", label: "AI Chat", icon: "💬" },
  { id: "opportunities", label: "Opportunities", icon: "↗" },
  { id: "scholarships", label: "Scholarships", icon: "✦" },
  { id: "connections", label: "Connections", icon: "⌁" },
];

type ResourceResult<K extends keyof DashboardData = keyof DashboardData> =
  | { key: K; value: DashboardData[K] }
  | { key: K; error: string };

async function capture<K extends keyof DashboardData>(
  key: K,
  request: Promise<DashboardData[K]>,
): Promise<ResourceResult<K>> {
  try {
    return { key, value: await request };
  } catch (error) {
    return { key, error: error instanceof Error ? error.message : "Could not load this section." };
  }
}

function dateOrder(left?: string | null, right?: string | null): number {
  return new Date(left || "").getTime() - new Date(right || "").getTime();
}

function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "S";
}

function greetingForTime(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function FeedRow({ item }: { item: DashboardFeedItem }) {
  return (
    <article className="feed-row">
      <span className="feed-dot" aria-hidden="true" />
      <div className="row-main">
        <strong>{item.title}</strong>
        {item.description && <span>{item.description}</span>}
      </div>
      <DateLabel value={item.fetched_at || item.due_date} prefix="" />
    </article>
  );
}

export default function App() {
  const [data, setData] = useState<DashboardData>({});
  const [profile, setProfile] = useState<DashboardData["profile"]>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<"checking" | "authenticated" | "signed-out" | "unavailable">("checking");
  const [authNotice, setAuthNotice] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [activeSection, setActiveSection] = useState("overview");
  const [darkMode, setDarkMode] = useState(() => {
    try { return localStorage.getItem("student-assistant-theme") === "dark"; }
    catch { return false; }
  });

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const results = await Promise.all([
      capture("apiInfo", studentApi.getInfo()),
      capture("dashboard", studentApi.getDashboard()),
      capture("assignments", studentApi.getAssignments()),
      capture("tasks", studentApi.getTasks()),
      capture("highPriorityTasks", studentApi.getHighPriorityTasks()),
      capture("opportunities", studentApi.getOpportunities()),
      capture("scholarships", studentApi.getScholarships()),
      capture("integrations", studentApi.getIntegrations()),
      capture("notifications", studentApi.getNotifications()),
    ]);

    const nextData: DashboardData = {};
    const nextErrors: Record<string, string> = {};
    for (const result of results) {
      if ("error" in result) nextErrors[result.key] = result.error;
      else Object.assign(nextData, { [result.key]: result.value });
    }
    setData(nextData);
    setErrors(nextErrors);
    setLastUpdated(new Date());
    setLoading(false);
  }, []);

  const checkSession = useCallback(async () => {
    setAuthStatus("checking");
    setAuthNotice("");
    try {
      const currentUser = await studentApi.getProfile();
      setProfile(currentUser);
      setAuthStatus("authenticated");
      void loadDashboard();
    } catch (error) {
      setProfile(undefined);
      if (error instanceof ApiError && error.status === 401) {
        setAuthStatus("signed-out");
      } else {
        setAuthStatus("unavailable");
        setAuthNotice(error instanceof Error ? error.message : "Unable to check your sign-in. Please try again.");
      }
    }
  }, [loadDashboard]);

  const handleAuthenticated = useCallback((user: NonNullable<DashboardData["profile"]>) => {
    setProfile(user);
    setAuthStatus("authenticated");
    setAuthNotice("");
    void loadDashboard();
  }, [loadDashboard]);

  const handleLogout = useCallback(async () => {
    setSigningOut(true);
    try {
      await studentApi.logout();
      setProfile(undefined);
      setData({});
      setErrors({});
      setAuthStatus("signed-out");
      setAuthNotice("");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setProfile(undefined);
        setData({});
        setAuthStatus("signed-out");
      } else {
        setAuthNotice(error instanceof Error ? error.message : "We could not sign you out. Please try again.");
      }
    } finally {
      setSigningOut(false);
    }
  }, []);

  useEffect(() => { void checkSession(); }, [checkSession]);

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? "dark" : "light";
    try { localStorage.setItem("student-assistant-theme", darkMode ? "dark" : "light"); }
    catch { /* The dashboard still works when browser storage is unavailable. */ }
  }, [darkMode]);

  useEffect(() => {
    const sections = navigation.map(({ id }) => document.getElementById(id)).filter((section): section is HTMLElement => section !== null);
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActiveSection(visible.target.id);
    }, { rootMargin: "-20% 0px -65% 0px", threshold: [0, 0.2, 0.5] });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  const assignments = data.assignments || [];
  const tasks = data.tasks || [];
  const highPriorityTasks = data.highPriorityTasks || [];
  const scholarships = data.scholarships || [];
  const integrations = data.integrations || [];
  const dashboardSummary = data.dashboard?.summary;
  const pendingAssignments = useMemo(
    () => assignments.filter((item) => !item.completed).sort((a, b) => dateOrder(a.due_date, b.due_date)),
    [assignments],
  );
  const upcomingDeadlines = dashboardSummary?.pendingDeadlines || [];
  const pendingTasks = useMemo(
    () => tasks.filter((task) => !task.completed).sort((a, b) => dateOrder(a.due_date, b.due_date)),
    [tasks],
  );
  const opportunities = data.opportunities || [];

  const totalErrors = Object.keys(errors).length;
  const firstName = profile?.name?.trim().split(/\s+/)[0] || "there";
  const pendingAssignmentCount = pendingAssignments.length;
  const pendingTaskCount = pendingTasks.length;
  const highPriorityCount = highPriorityTasks.length || pendingTasks.filter((task) => task.priority?.toLowerCase() === "high").length;
  const savedOpportunities = opportunities.filter((item) => item.saved);
  const savedScholarships = scholarships.filter((item) => item.saved);
  const trackedApplications = [...opportunities, ...scholarships].filter((item) => item.application_status);
  const appliedCount = trackedApplications.filter((item) => item.application_status === "Applied").length;
  const shortlistedCount = trackedApplications.filter((item) => item.application_status === "Shortlisted").length;
  const selectedCount = trackedApplications.filter((item) => item.application_status === "Selected").length;
  const upcomingApplications = [...opportunities, ...scholarships]
    .filter((item) => item.saved || item.application_status)
    .filter((item) => item.deadline && new Date(item.deadline).getTime() >= Date.now())
    .sort((left, right) => dateOrder(left.deadline, right.deadline))
    .slice(0, 4);

  if (authStatus === "checking") {
    return <main className="auth-checking"><span className="brand-mark" aria-hidden="true">S</span><span className="auth-spinner" aria-hidden="true" />Checking your sign-in…</main>;
  }
  if (authStatus !== "authenticated" || !profile) {
    return <AuthPage onAuthenticated={handleAuthenticated} notice={authNotice || undefined} onRetry={authStatus === "unavailable" ? () => void checkSession() : undefined} />;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#overview" aria-label="Student life dashboard home">
          <span className="brand-mark" aria-hidden="true">S</span>
          <span>orbit<span className="brand-dot">.</span><small>STUDENT LIFE</small></span>
        </a>
        <div className="topbar-right">
          <span className={`mode-badge${data.apiInfo?.dataMode === "development-mock" ? " demo" : ""}`}>
            <span className="mode-dot" />{data.apiInfo?.dataMode === "development-mock" ? "Demo workspace" : data.apiInfo ? "Connected" : loading ? "Connecting…" : "Offline"}
          </span>
          <button className="icon-button theme-button" type="button" onClick={() => setDarkMode((value) => !value)} aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"}>
            {darkMode ? "☼" : "☾"}
          </button>
          <NotificationCenter items={data.notifications || []} error={errors.notifications} onChanged={loadDashboard} />
          <div className="profile-chip" title={profile?.email || "Student profile"}>
            <span className="avatar">{initials(profile?.name || "Student")}</span>
            <span className="profile-name">{profile?.name || (loading ? "Loading profile…" : "Student")}</span>
            <button className="profile-edit-button" type="button" onClick={() => setProfileEditorOpen(true)}>Edit profile</button>
            <button className="logout-button" type="button" onClick={() => void handleLogout()} disabled={signingOut}>
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      </header>

      {profileEditorOpen && profile && (
        <ProfileEditor
          profile={profile}
          onClose={() => setProfileEditorOpen(false)}
          onSaved={(updatedProfile) => { setProfile(updatedProfile); setProfileEditorOpen(false); }}
        />
      )}

      <div className="layout">
        <aside className="sidebar" aria-label="Main navigation">
          <span className="sidebar-label">WORKSPACE</span>
          <nav>
            {navigation.map((item) => (
              <a
                className={`nav-link${activeSection === item.id ? " active" : ""}`}
                href={`#${item.id}`}
                key={item.id}
                onClick={() => setActiveSection(item.id)}
              >
                <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                {item.label}
                {item.id === "tasks" && highPriorityCount > 0 && <span className="nav-count">{highPriorityCount}</span>}
              </a>
            ))}
          </nav>
          <div className="sidebar-tip">
            <span className="tip-sparkle" aria-hidden="true">✦</span>
            <strong>One step at a time</strong>
            <p>Your goals are closer than they look. Keep showing up.</p>
          </div>
          <div className="sidebar-footer"><span className="online-dot" /> All systems operational</div>
        </aside>

        <main className="main-content">
          <div className="page-heading" id="overview">
            <div>
              <div className="date-overline">{new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())}</div>
              <h1>{greetingForTime()}, {firstName}<span className="wave" aria-hidden="true">✦</span></h1>
              <p>Here’s what’s happening with your student life today.</p>
            </div>
            <button className="refresh-button" type="button" onClick={() => void loadDashboard()} disabled={loading}>
              <span className={loading ? "refresh-spin" : ""} aria-hidden="true">↻</span>
              {loading ? "Refreshing…" : "Refresh data"}
            </button>
          </div>

          {totalErrors > 0 && (
            <div className="global-notice" role="status">
              <span aria-hidden="true">!</span>
              <div><strong>Some sections could not be updated.</strong><p>Available information is still shown below. Try refreshing in a moment.</p></div>
              <button type="button" onClick={() => void loadDashboard()}>Try again</button>
            </div>
          )}

          <section className="metrics-grid" aria-label="Overview statistics">
            <MetricCard label="To-do assignments" value={loading && !data.assignments ? "—" : pendingAssignmentCount} detail="Waiting for your attention" icon="▤" tone="violet" />
            <MetricCard label="Pending tasks" value={loading && !data.tasks ? "—" : pendingTaskCount} detail="Small steps, big progress" icon="✓" tone="blue" />
            <MetricCard label="High priority" value={loading && !data.highPriorityTasks ? "—" : highPriorityCount} detail="Best to tackle these first" icon="↗" tone="amber" />
            <MetricCard label="Saved opportunities" value={loading && !data.opportunities ? "—" : savedOpportunities.length} detail="Your bookmarked options" icon="♡" tone="violet" />
            <MetricCard label="Saved scholarships" value={loading && !data.scholarships ? "—" : savedScholarships.length} detail="Funding to follow up" icon="✦" tone="green" />
          </section>

          <div className="application-overview">
            <SectionCard title="Application progress" subtitle="A quick look at the opportunities you’re tracking" action={<span className="count-label">{trackedApplications.length} tracked</span>}>
              <div className="progress-summary">
                <div><strong>{appliedCount}</strong><span>Applied</span></div>
                <div><strong>{shortlistedCount}</strong><span>Shortlisted</span></div>
                <div><strong>{selectedCount}</strong><span>Selected</span></div>
                <a href="#opportunities">Update progress <span aria-hidden="true">→</span></a>
              </div>
            </SectionCard>
            <SectionCard title="Saved application deadlines" subtitle="Your next upcoming saved opportunities and awards" action={<a className="text-link" href="#scholarships">View saved <span aria-hidden="true">→</span></a>}>
              {loading && !data.opportunities && !data.scholarships ? <LoadingRows count={2} /> : upcomingApplications.length === 0 ? (
                <EmptyState title="No saved deadlines coming up" message="Save an opportunity or scholarship to keep its deadline in view." />
              ) : <div className="list-stack">{upcomingApplications.map((item) => <article className="feed-row" key={`saved-deadline-${"name" in item ? "scholarship" : "opportunity"}-${item.id}`}><span className="feed-dot" aria-hidden="true" /><div className="row-main"><strong>{"name" in item ? item.name : item.title}</strong><span>{"name" in item ? item.provider || "Scholarship" : item.source || item.category || "Opportunity"}{item.application_status ? ` · ${item.application_status}` : " · Not started"}</span></div><DateLabel value={item.deadline} prefix="Due" /></article>)}</div>}
            </SectionCard>
          </div>

          <div className="dashboard-grid">
            <div id="assignments" className="anchor-section">
              <ManagementSection
                kind="assignments"
                items={assignments}
                loading={loading}
                error={errors.assignments}
                onChanged={loadDashboard}
              />
            </div>

            <div className="anchor-section">
              <SectionCard title="Upcoming deadlines" subtitle="Important dates from your connected apps">
                {loading && !data.dashboard ? <LoadingRows count={2} /> : errors.dashboard ? <SectionError message={errors.dashboard} /> : upcomingDeadlines.length === 0 ? (
                  <EmptyState title="Nothing due soon" message="New deadlines from connected apps will show up here." />
                ) : <div className="list-stack">{upcomingDeadlines.slice(0, 3).map((item) => <FeedRow key={item.id} item={item} />)}</div>}
              </SectionCard>
            </div>
          </div>

          <div id="tasks" className="anchor-section section-space">
            <ManagementSection
              kind="tasks"
              items={tasks}
              loading={loading}
              error={errors.tasks}
              onChanged={loadDashboard}
            />
          </div>

          <div id="ai-assistant" className="anchor-section section-space">
            <AiAssistantSection onTasksSaved={loadDashboard} />
          </div>

          <div id="ai-chat" className="anchor-section section-space">
            <AiChatSection onContextRefresh={loadDashboard} />
          </div>

          <div id="opportunities" className="anchor-section section-space">
            <CatalogSection kind="opportunities" items={opportunities} loading={loading} error={errors.opportunities} onChanged={loadDashboard} />
          </div>

          <div id="scholarships" className="anchor-section section-space">
            <CatalogSection kind="scholarships" items={scholarships} loading={loading} isDemo={data.apiInfo?.dataMode === "development-mock"} error={errors.scholarships} onChanged={loadDashboard} />
          </div>

          <div id="connections" className="anchor-section section-space">
            <IntegrationSection items={integrations} loading={loading} error={errors.integrations} onChanged={loadDashboard} />
          </div>

          <footer className="page-footer">
            <span>Made for your next chapter.</span>
            <span>{lastUpdated ? `Last synced ${new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(lastUpdated)}` : "Waiting to sync"}</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
