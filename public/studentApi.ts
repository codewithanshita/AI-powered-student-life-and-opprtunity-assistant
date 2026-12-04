import type {
  ApiInfo,
  AuthenticationResponse,
  Assignment,
  AssignmentInput,
  AssignmentPatch,
  ApplicationStatus,
  AssignmentAnalysis,
  Credentials,
  DashboardPayload,
  Integration,
  Opportunity,
  OnboardingProgress,
  RegistrationDetails,
  Scholarship,
  StudentNotification,
  StudentProfile,
  StudentTask,
  TaskInput,
  TaskPatch,
  EmailMessage,
  GoogleAuthenticationRequest,
} from "./types";

const API_BASE = "/api";

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

async function requestJson<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error("Can’t reach the student assistant server. Check that the backend is running.");
  }

  const payload = await response.json().catch(() => ({})) as { message?: string };
  if (!response.ok) {
    throw new ApiError(payload.message || `The request failed (HTTP ${response.status}). Please try again.`, response.status);
  }
  return payload as T;
}

export const studentApi = {
  getInfo: () => requestJson<ApiInfo>(""),
  getProfile: () => requestJson<StudentProfile>("/auth/me"),
  updateProfile: (name: string) => requestJson<StudentProfile>("/auth/me", "PUT", { name }),
  getDashboard: () => requestJson<DashboardPayload>("/dashboard"),
  getAssignments: () => requestJson<Assignment[]>("/assignments"),
  createAssignment: (assignment: AssignmentInput) => requestJson<Assignment>("/assignments", "POST", assignment),
  updateAssignment: (id: number, patch: AssignmentPatch) => requestJson<Assignment>(`/assignments/${id}`, "PUT", patch),
  deleteAssignment: (id: number) => requestJson<{ message: string }>(`/assignments/${id}`, "DELETE"),
  getTasks: () => requestJson<StudentTask[]>("/tasks"),
  createTask: (task: TaskInput) => requestJson<StudentTask>("/tasks", "POST", task),
  updateTask: (id: number, patch: TaskPatch) => requestJson<StudentTask>(`/tasks/${id}`, "PUT", patch),
  deleteTask: (id: number) => requestJson<{ message: string }>(`/tasks/${id}`, "DELETE"),
  getHighPriorityTasks: () => requestJson<StudentTask[]>("/tasks/priority/high"),
  getOpportunities: () => requestJson<Opportunity[]>("/opportunities"),
  updateOpportunityTracking: (id: number, patch: { saved?: boolean; application_status?: ApplicationStatus | null }) =>
    requestJson<{ id: number; saved: boolean; application_status: ApplicationStatus | null }>(`/opportunities/${id}/tracking`, "PUT", patch),
  getScholarships: () => requestJson<Scholarship[]>("/scholarships"),
  updateScholarshipTracking: (id: number, patch: { saved?: boolean; application_status?: ApplicationStatus | null }) =>
    requestJson<{ id: number; saved: boolean; application_status: ApplicationStatus | null }>(`/scholarships/${id}/tracking`, "PUT", patch),
  getIntegrations: async () => {
    const result = await requestJson<{ integrations: Integration[] }>("/integrations");
    return result.integrations;
  },
  connectIntegration: (platform: string) =>
    requestJson<{ message: string; integration: Integration }>("/integrations/connect", "POST", { platform }),
  disconnectIntegration: (platform: string) =>
    requestJson<{ message: string }>("/integrations/disconnect", "POST", { platform }),
  getNotifications: () => requestJson<StudentNotification[]>("/notifications"),
  getGmailStatus: () => requestJson<{ connected: boolean; configured: boolean }>("/integrations/gmail/status"),
  fetchGmailEmails: (limit?: number) =>
    requestJson<EmailMessage[]>("/integrations/gmail/emails" + (limit !== undefined ? `?limit=${limit}` : "")),
  startGmailConnect: () => {
    window.location.href = `${API_BASE}/integrations/gmail/connect`;
  },
  disconnectGmail: () =>
    requestJson<{ message: string }>("/integrations/gmail/disconnect", "DELETE"),
  markNotificationRead: (id: number) =>
    requestJson<StudentNotification>(`/notifications/${id}/read`, "PUT", {}),
  login: (credentials: Credentials) => requestJson<AuthenticationResponse>("/auth/login", "POST", credentials),
  loginWithGoogle: (credential: string) =>
    requestJson<AuthenticationResponse>("/auth/google", "POST", { credential } satisfies GoogleAuthenticationRequest),
  register: (details: RegistrationDetails) => requestJson<AuthenticationResponse>("/auth/register", "POST", details),
  logout: () => requestJson<{ message: string }>("/auth/logout", "POST", {}),
  getOnboardingProgress: () => requestJson<OnboardingProgress>("/auth/me/onboarding"),
  updateOnboardingProgress: (progress: OnboardingProgress) =>
    requestJson<OnboardingProgress>("/auth/me/onboarding", "PUT", progress),
  analyzeAssignment: (instructions: string) => requestJson<{ analysis: AssignmentAnalysis }>("/ai/assignment-analysis", "POST", { instructions }),
  chatAssistant: (message: string) => requestJson<{ reply: string }>("/ai/chat", "POST", { message }),
};
