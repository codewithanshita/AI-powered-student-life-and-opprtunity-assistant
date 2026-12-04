export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  created_at: string;
}

export interface Assignment {
  id: number;
  title: string;
  description: string;
  due_date: string;
  category: string | null;
  completed: boolean;
  created_at: string;
}

export interface Task {
  id: number;
  title: string;
  description: string;
  due_date: string;
  priority: "High" | "Medium" | "Low";
  category: string | null;
  completed: boolean;
  created_at: string;
}

export interface Opportunity {
  id: number;
  title: string;
  description: string;
  deadline: string;
  category: string | null;
  location: string | null;
  eligibility: string | null;
  link: string | null;
  saved: boolean;
  application_status: string | null;
  created_at: string;
}

export interface Scholarship {
  id: number;
  name: string;
  provider: string | null;
  description: string;
  amount: string;
  deadline: string;
  eligibility: string | null;
  documents: string | null;
  state: string | null;
  category: string | null;
  link: string | null;
  saved: boolean;
  application_status: string | null;
  created_at: string;
}

export async function getAssignments(): Promise<ApiResponse<any[]>> {
  const res = await fetch("/api/assignments", { credentials: "include" });
  return res.json();
}

export async function createAssignment(assignment: any): Promise<ApiResponse<any>> {
  const res = await fetch("/api/assignments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(assignment),
    credentials: "include",
  });
  return res.json();
}

export async function getTasks(): Promise<ApiResponse<any[]>> {
  const res = await fetch("/api/tasks", { credentials: "include" });
  return res.json();
}

export async function createTask(task: any): Promise<ApiResponse<any>> {
  const res = await fetch("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(task),
    credentials: "include",
  });
  return res.json();
}

export async function getDashboardData(): Promise<ApiResponse> {
  const res = await fetch("/api/dashboard", { credentials: "include" });
  return res.json();
}

export async function getOpportunities(): Promise<ApiResponse<any[]>> {
  const res = await fetch("/api/opportunities", { credentials: "include" });
  return res.json();
}

export async function createOpportunity(opportunity: any): Promise<ApiResponse<any>> {
  const res = await fetch("/api/opportunities", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(opportunity),
    credentials: "include",
  });
  return res.json();
}

export async function updateOpportunityTracking(
  id: number,
  tracking: any
): Promise<ApiResponse> {
  const res = await fetch(`/api/opportunities/${id}/tracking`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tracking),
    credentials: "include",
  });
  return res.json();
}

export async function deleteOpportunity(id: number): Promise<ApiResponse> {
  const res = await fetch(`/api/opportunities/${id}`, {
    method: "DELETE",
    credentials: "include",
  });
  return res.json();
}

export async function getScholarships(): Promise<ApiResponse<any[]>> {
  const res = await fetch("/api/scholarships", { credentials: "include" });
  return res.json();
}

export async function createScholarship(scholarship: any): Promise<ApiResponse<any>> {
  const res = await fetch("/api/scholarships", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(scholarship),
    credentials: "include",
  });
  return res.json();
}

export async function updateScholarshipTracking(
  id: number,
  tracking: any
): Promise<ApiResponse> {
  const res = await fetch(`/api/scholarships/${id}/tracking`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tracking),
    credentials: "include",
  });
  return res.json();
}

export async function deleteScholarship(id: number): Promise<ApiResponse> {
  const res = await fetch(`/api/scholarships/${id}`, {
    method: "DELETE",
    credentials: "include",
  });
  return res.json();
}

export async function analyzeAssignmentInstructions(
  instructions: string
): Promise<ApiResponse> {
  const res = await fetch("/api/ai/assignment-analysis", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ instructions }),
    credentials: "include",
  });
  return res.json();
}

export async function sendChatMessage(message: string): Promise<ApiResponse<{ reply: string }>> {
  const res = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
    credentials: "include",
  });
  return res.json();
}

export async function getNotifications(): Promise<ApiResponse<any[]>> {
  const res = await fetch("/api/notifications", { credentials: "include" });
  return res.json();
}

export async function markNotificationRead(notificationId: number): Promise<ApiResponse> {
  const res = await fetch(`/api/notifications/${notificationId}/read`, {
    method: "PUT",
    credentials: "include",
  });
  return res.json();
}

export async function getCurrentUser(): Promise<ApiResponse<User>> {
  const res = await fetch("/api/auth/me", { credentials: "include" });
  return res.json();
}

export async function updateUserProfile(name: string): Promise<ApiResponse<User>> {
  const res = await fetch("/api/auth/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
    credentials: "include",
  });
  return res.json();
}