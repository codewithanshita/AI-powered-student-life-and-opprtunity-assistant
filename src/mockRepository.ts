import type { Opportunity, Scholarship, StudentProfile } from "./types";

export type MockCollection = "assignments" | "tasks" | "opportunities" | "scholarships";
type MockRecord = Record<string, any>;

const dateInDays = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const collections: Record<MockCollection, MockRecord[]> = {
  assignments: [
    { id: 1, title: "Research Methods Literature Review", description: "Compare three recent studies for the methods seminar.", due_date: dateInDays(2), category: "Research", completed: false, user_id: 1, created_at: dateInDays(-5) },
    { id: 2, title: "Calculus Problem Set 6", description: "Complete exercises on integration techniques.", due_date: dateInDays(5), category: "Mathematics", completed: false, user_id: 1, created_at: dateInDays(-3) },
    { id: 3, title: "Campus Sustainability Reflection", description: "Write a short reflection on the campus energy audit.", due_date: dateInDays(-1), category: "Writing", completed: true, user_id: 1, created_at: dateInDays(-10) },
  ],
  tasks: [
    { id: 1, title: "Prepare seminar reading notes", description: "Summarize the two assigned papers.", due_date: dateInDays(1), priority: "High", category: "Study", completed: false, user_id: 1, created_at: dateInDays(-2) },
    { id: 2, title: "Book a career advising appointment", description: "Review internship application materials.", due_date: dateInDays(4), priority: "Medium", category: "Career", completed: false, user_id: 1, created_at: dateInDays(-1) },
    { id: 3, title: "Submit club event reimbursement", description: "Upload receipts to the student activities office.", due_date: dateInDays(7), priority: "Low", category: "Campus", completed: false, user_id: 1, created_at: dateInDays(0) },
  ],
  opportunities: [
    { id: 1, title: "Summer Data Research Internship", description: "Work with a faculty team on student success analytics.", source: "University Research Office", deadline: dateInDays(12), category: "Internship", eligibility: "Undergraduate students with basic data analysis experience.", location: "Campus research lab", link: "https://example.edu/careers/research-internship", created_at: dateInDays(-1) },
    { id: 2, title: "Student Innovation Challenge", description: "Pitch a practical solution to a campus community need.", source: "Student Engagement", deadline: dateInDays(20), category: "Competition", eligibility: "Current students; teams of up to four are welcome.", location: "Online and campus showcase", link: "https://example.edu/students/innovation", created_at: dateInDays(-3) },
    { id: 3, title: "Campus Sustainability Hackathon", description: "Build a prototype to help reduce campus waste.", source: "Office of Sustainability", deadline: dateInDays(9), category: "Hackathon", eligibility: "Open to all enrolled students.", location: "Innovation Hall", link: "https://example.edu/sustainability/hackathon", created_at: dateInDays(-2) },
    { id: 4, title: "Peer Learning Assistant", description: "Support first-year students in weekly study sessions.", source: "Academic Success Center", deadline: dateInDays(16), category: "Job", eligibility: "Good standing and a B or higher in the supported course.", location: "On campus", link: "https://example.edu/jobs/peer-learning", created_at: dateInDays(-4) },
  ],
  scholarships: [
    { id: 1, name: "Future Leaders Scholarship", provider: "Student Opportunity Fund", description: "Merit award for students demonstrating leadership and service.", amount: "$2,500", deadline: dateInDays(18), eligibility: "Undergraduate students with a 3.0 GPA and community involvement.", state: "All States", link: "https://example.edu/aid/future-leaders", created_at: dateInDays(-2) },
    { id: 2, name: "STEM Opportunity Grant", provider: "STEM Education Foundation", description: "Support for students pursuing science, technology, engineering, or math.", amount: "$1,500", deadline: dateInDays(30), eligibility: "Enrolled in an eligible STEM program; financial need considered.", state: "All States", link: "https://example.edu/aid/stem-opportunity", created_at: dateInDays(-4) },
    { id: 3, name: "Community Impact Award", provider: "Campus Alumni Association", description: "Recognizes students who make a positive difference in their communities.", amount: "$1,000", deadline: dateInDays(25), eligibility: "Submit a brief description of a community service project.", state: "All States", link: "https://example.edu/aid/community-impact", created_at: dateInDays(-5) },
  ],
};

const demoUser = {
  id: 1,
  name: "Alex Morgan",
  email: "alex.morgan@example.test",
  role: "student",
  created_at: dateInDays(-60),
  onboardingProgress: JSON.stringify({
    step: 0,
    completed: false,
    collectedData: {},
  }),
};
const users: Array<MockRecord> = [{ ...demoUser, password: "" }];
let nextUserId = 2;

const integrations: MockRecord[] = [];
let nextIntegrationId = 1;
const sessions = new Map<string, { userId: number; expiresAt: number }>();
const notifications = new Map<number, MockRecord[]>();
let nextNotificationId = 1;
type Tracking = { saved: boolean; application_status: string | null; updated_at: string };
const opportunityTracking = new Map<string, Tracking>();
const scholarshipTracking = new Map<string, Tracking>();

const dashboardSummary: Record<string, MockRecord[]> = {
  importantMessages: [
    { id: 1, title: "Advising appointment reminder", description: "Your academic advising appointment is this Thursday.", source_platform: "Google Classroom", data_type: "message", fetched_at: dateInDays(0) },
  ],
  collegeNotices: [
    { id: 2, title: "Library extended study hours", description: "The main library will remain open until midnight during midterms.", source_platform: "Google Classroom", data_type: "notice", fetched_at: dateInDays(-1) },
  ],
  pendingAssignments: collections.assignments.filter((item) => !item.completed).map((item) => ({ ...item, data_type: "assignment", fetched_at: item.due_date })),
  pendingDeadlines: [
    { id: 3, title: "Course registration opens", description: "Review your degree plan before registration.", source_platform: "Google Classroom", data_type: "deadline", fetched_at: dateInDays(3) },
  ],
  internshipOpportunities: [
    { id: 4, title: "Student Research Assistant", description: "Part-time spring research role in the student success lab.", source_platform: "Google Classroom", data_type: "internship", fetched_at: dateInDays(15) },
  ],
  jobOpportunities: [
    { id: 5, title: "Campus Technology Desk Assistant", description: "Flexible on-campus support role for student employees.", source_platform: "Google Classroom", data_type: "job", fetched_at: dateInDays(10) },
  ],
  savedResources: [
    { id: 6, title: "Writing Center appointment guide", description: "How to book a peer writing consultation.", source_platform: "Google Classroom", data_type: "resource", fetched_at: dateInDays(-2) },
  ],
  githubActivity: [
    { id: 7, title: "Updated course project README", description: "Recent activity in your coursework repository.", source_platform: "GitHub", data_type: "github", fetched_at: dateInDays(-1) },
  ],
  events: [
    { id: 8, title: "Career fair preparation workshop", description: "Practice introductions and review your resume.", source_platform: "Google Classroom", data_type: "event", fetched_at: dateInDays(6) },
  ],
};

export function listRecords(
  collection: MockCollection,
  sortField: string,
  direction: "asc" | "desc" = "asc",
  userId = 1,
): MockRecord[] {
  const rows = clone(collections[collection].filter((row) => row.user_id === userId));
  return rows.sort((a, b) => {
    const left = a[sortField];
    const right = b[sortField];
    const comparison = typeof left === "string" && typeof right === "string"
      ? left.localeCompare(right)
      : new Date(left).getTime() - new Date(right).getTime();
    return direction === "asc" ? comparison : -comparison;
  });
}

export function listCatalogRecords(collection: "opportunities" | "scholarships", userId: number): MockRecord[] {
  const rows: MockRecord[] = clone(collections[collection].filter((row) => row.user_id === undefined || row.user_id === userId));
  return rows
    .map((row): MockRecord => ({
      ...row,
      ...(collection === "opportunities" ? getMockOpportunityTracking(userId, row.id) : getMockScholarshipTracking(userId, row.id)),
    }))
    .sort((left, right) => new Date(left.deadline || 0).getTime() - new Date(right.deadline || 0).getTime());
}

function trackingKey(userId: number, itemId: number): string {
  return `${userId}:${itemId}`;
}

function trackingValue(map: Map<string, Tracking>, userId: number, itemId: number): Tracking {
  return map.get(trackingKey(userId, itemId)) || { saved: false, application_status: null, updated_at: "" };
}

export function getMockOpportunityTracking(userId: number, itemId: number): Tracking {
  return clone(trackingValue(opportunityTracking, userId, itemId));
}

export function updateMockOpportunityTracking(userId: number, itemId: number, patch: Partial<Tracking>): Tracking | undefined {
  if (!collections.opportunities.some((item) => item.id === itemId && (item.user_id === undefined || item.user_id === userId))) return undefined;
  const key = trackingKey(userId, itemId);
  const next = { ...trackingValue(opportunityTracking, userId, itemId), ...patch, updated_at: new Date().toISOString() };
  opportunityTracking.set(key, next);
  return clone(next);
}

export function getMockScholarshipTracking(userId: number, itemId: number): Tracking {
  return clone(trackingValue(scholarshipTracking, userId, itemId));
}

export function updateMockScholarshipTracking(userId: number, itemId: number, patch: Partial<Tracking>): Tracking | undefined {
  if (!collections.scholarships.some((item) => item.id === itemId && (item.user_id === undefined || item.user_id === userId))) return undefined;
  const key = trackingKey(userId, itemId);
  const next = { ...trackingValue(scholarshipTracking, userId, itemId), ...patch, updated_at: new Date().toISOString() };
  scholarshipTracking.set(key, next);
  return clone(next);
}

export function createRecord(collection: MockCollection, values: MockRecord, userId = 1): MockRecord {
  const rows = collections[collection];
  const record = {
    id: Math.max(0, ...rows.map((row) => row.id)) + 1,
    created_at: new Date().toISOString(),
    completed: false,
    ...values,
    user_id: userId,
  };
  rows.push(record);
  return clone(record);
}

export function updateRecord(collection: MockCollection, id: number, values: MockRecord, userId = 1): MockRecord | undefined {
  const record = collections[collection].find((item) => item.id === id && item.user_id === userId);
  if (!record) return undefined;
  Object.assign(record, Object.fromEntries(Object.entries(values).filter(([key, value]) => key !== "id" && key !== "user_id" && value !== undefined)));
  return clone(record);
}

export function deleteRecord(collection: MockCollection, id: number, userId = 1): MockRecord | undefined {
  const rows = collections[collection];
  const index = rows.findIndex((item) => item.id === id && item.user_id === userId);
  if (index < 0) return undefined;
  return clone(rows.splice(index, 1)[0]);
}

export function getDemoUser(): MockRecord {
  const demo = users.find((user) => user.id === 1);
  if (!demo) return clone(demoUser);
  const { password: _password, ...safeUser } = demo;
  return clone(safeUser);
}

export function findMockUserByEmail(email: string): MockRecord | undefined {
  const user = users.find((item) => item.email.toLowerCase() === email.toLowerCase());
  return user ? clone(user) : undefined;
}

export function getMockUserForLogin(email: string): MockRecord | undefined {
  const user = users.find((item) => item.email.toLowerCase() === email.toLowerCase());
  return user ? clone(user) : undefined;
}

export function createMockUser(name: string, email: string, password: string): MockRecord {
  const user = { ...demoUser, id: nextUserId++, name, email, password, created_at: new Date().toISOString() };
  users.push(user);
  const { password: _password, ...safeUser } = user;
  return clone(safeUser);
}

export function getMockUserById(id: number): MockRecord | undefined {
  const user = users.find((item) => item.id === id);
  if (!user) return undefined;
  const { password: _password, ...safeUser } = user;
  return clone(safeUser);
}

// Onboarding progress tracking per user
export interface OnboardingProgress {
  step: number; // 1-6, 0 = not started
  completed: boolean;
  collectedData: {
    name?: string;
    collegeUniversity?: string;
    degree?: string;
    branchFieldOfStudy?: string;
    currentAcademicYear?: number;
    graduationYear?: number;
    skills?: string[];
    interests?: string[];
    careerGoals?: string[];
    preferredCategories?: string[];
    selectedPlatforms?: string[];
  };
}

const defaultOnboardingProgress: OnboardingProgress = {
  step: 0,
  completed: false,
  collectedData: {},
};

export function getMockOnboardingProgress(userId: number): OnboardingProgress {
  // Find user and return their onboarding progress, or default if not found
  const user = users.find((item) => item.id === userId);
  if (!user) return defaultOnboardingProgress;
  
  const progressStr = user.onboardingProgress;
  if (!progressStr) return defaultOnboardingProgress;
  
  try {
    const progress = JSON.parse(progressStr) as OnboardingProgress;
    return { ...defaultOnboardingProgress, ...progress };
  } catch {
    return defaultOnboardingProgress;
  }
}

export function saveMockOnboardingProgress(userId: number, progress: OnboardingProgress): OnboardingProgress {
  const user = users.find((item) => item.id === userId);
  if (!user) return defaultOnboardingProgress;
  
  user.onboardingProgress = JSON.stringify(progress);
  return clone(progress);
}

export function isOnboardingComplete(userId: number): boolean {
  const progress = getMockOnboardingProgress(userId);
  return progress.completed && progress.step >= 6;
}

export function isProfileCompleted(userId: number): boolean {
  const progress = getMockOnboardingProgress(userId);
  return progress.completed && progress.step > 0;
}

export function updateMockUserName(id: number, name: string): MockRecord | undefined {
  const user = users.find((item) => item.id === id);
  if (!user) return undefined;
  user.name = name;
  const { password: _password, ...safeUser } = user;
  return clone(safeUser);
}

export function updateMockUserProfile(id: number, profile: Partial<StudentProfile> & { name?: string }): MockRecord | undefined {
  const user = users.find((item) => item.id === id);
  if (!user) return undefined;
  
  const updatedName = profile.fullName ?? profile.name;
  if (updatedName !== undefined) {
    user.fullName = updatedName;
    user.name = updatedName;
  }
  if (profile.collegeUniversity !== undefined) user.collegeUniversity = profile.collegeUniversity;
  if (profile.degree !== undefined) user.degree = profile.degree;
  if (profile.branchFieldOfStudy !== undefined) user.branchFieldOfStudy = profile.branchFieldOfStudy;
  if (profile.currentAcademicYear !== undefined) user.currentAcademicYear = profile.currentAcademicYear;
  if (profile.graduationYear !== undefined) user.graduationYear = profile.graduationYear;
  if (profile.cGPA !== undefined) user.cGPA = profile.cGPA;
  if (profile.technicalSkills !== undefined) user.technicalSkills = profile.technicalSkills;
  if (profile.softSkills !== undefined) user.softSkills = profile.softSkills;
  if (profile.areasOfInterest !== undefined) user.areasOfInterest = profile.areasOfInterest;
  if (profile.preferredJobRoles !== undefined) user.preferredJobRoles = profile.preferredJobRoles;
  if (profile.preferredInternshipDomains !== undefined) user.preferredInternshipDomains = profile.preferredInternshipDomains;
  if (profile.preferredLocations !== undefined) user.preferredLocations = profile.preferredLocations;
  if (profile.workPreference !== undefined) user.workPreference = profile.workPreference;
  if (profile.relevantExperienceAndProjects !== undefined) user.relevantExperienceAndProjects = profile.relevantExperienceAndProjects;
  if (profile.certifications !== undefined) user.certifications = profile.certifications;
  
  const { password: _password, ...safeUser } = user;
  return clone(safeUser);
}

export function listMockIntegrations(userId: number): MockRecord[] {
  return clone(integrations.filter((item) => item.user_id === userId));
}

export function listMockNotifications(userId: number): MockRecord[] {
  let userNotifications = notifications.get(userId);
  if (!userNotifications) {
    userNotifications = [{
      id: nextNotificationId++,
      user_id: userId,
      title: "Welcome to your workspace",
      message: "Add assignments and tasks to start building your plan.",
      type: "welcome",
      read: false,
      created_at: new Date().toISOString(),
    }];
    notifications.set(userId, userNotifications);
  }
  return clone(userNotifications.sort((left, right) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime()));
}

export function markMockNotificationRead(userId: number, notificationId: number): MockRecord | undefined {
  const notification = notifications.get(userId)?.find((item) => item.id === notificationId);
  if (!notification) return undefined;
  notification.read = true;
  return clone(notification);
}

export function createMockSession(id: string, userId: number, expiresAt: Date): void {
  sessions.set(id, { userId, expiresAt: expiresAt.getTime() });
}

export function hasMockSession(id: string, userId: number): boolean {
  const session = sessions.get(id);
  if (!session) return false;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(id);
    return false;
  }
  return session.userId === userId;
}

export function deleteMockSession(id: string, userId: number): void {
  if (sessions.get(id)?.userId === userId) sessions.delete(id);
}

export function saveMockIntegration(userId: number, values: MockRecord): MockRecord {
  const existing = integrations.find((item) => item.user_id === userId && item.platform === values.platform);
  if (existing) {
    Object.assign(existing, {
      platform_user_id: values.platformUserId,
      permissions: values.permissions || [],
      status: "oauth_required",
      updated_at: new Date().toISOString(),
    });
    return clone(existing);
  }
  const integration = {
    id: nextIntegrationId++, user_id: userId, platform: values.platform,
    platform_user_id: values.platformUserId, permissions: values.permissions || [],
    status: "oauth_required", connected_at: null, updated_at: new Date().toISOString(),
  };
  integrations.push(integration);
  return clone(integration);
}

export function removeMockIntegration(userId: number, platform: string): boolean {
  const index = integrations.findIndex((item) => item.user_id === userId && item.platform === platform);
  if (index < 0) return false;
  integrations.splice(index, 1);
  return true;
}

export function getMockIntegration(userId: number, platform: string): MockRecord | undefined {
  const integration = integrations.find((item) => item.user_id === userId && item.platform === platform);
  return integration ? clone(integration) : undefined;
}

export function getMockDashboard(userId: number): MockRecord {
  const emptySummary = Object.fromEntries(Object.keys(dashboardSummary).map((key) => [key, []])) as Record<string, MockRecord[]>;
  const summary = userId === 1 ? clone(dashboardSummary) : emptySummary;
  const userIntegrations = listMockIntegrations(userId);
  const connected = userIntegrations.filter((item) => item.status === "connected");
  const data = Object.values(summary).flat();
  return {
    userId,
    summary,
    integrations: connected.map((integration) => ({
      ...integration,
      data: data.filter((item) => item.source_platform === integration.platform).slice(0, 10),
    })),
  };
}

export function getMockDashboardCategory(userId: number, category: string): MockRecord[] {
  const dashboard = getMockDashboard(userId);
  return dashboard.summary[category] || [];
}
