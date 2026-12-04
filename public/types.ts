export interface StudentProfile {
  id: number;
  name: string;
  email: string;
  role?: string;
  created_at?: string;
  onboardingProgress?: OnboardingProgress;
}

export interface OnboardingProgress {
  step: number;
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

export interface Credentials {
  email: string;
  password: string;
}

export interface RegistrationDetails extends Credentials {
  name: string;
}

export interface AuthenticationResponse {
  user: StudentProfile;
}

export interface GoogleAuthenticationRequest {
  credential: string;
}

export interface Assignment {
  id: number;
  title: string;
  description?: string | null;
  due_date: string;
  category?: string | null;
  completed: boolean;
  user_id?: number;
  created_at?: string;
}

export interface StudentTask {
  id: number;
  title: string;
  description?: string | null;
  due_date: string;
  priority?: string | null;
  category?: string | null;
  completed: boolean;
  user_id?: number;
  created_at?: string;
}

export type AssignmentInput = Pick<Assignment, "title" | "due_date"> & Partial<Pick<Assignment, "description" | "category" | "completed">>;
export type AssignmentPatch = Partial<AssignmentInput>;
export type TaskInput = Pick<StudentTask, "title" | "due_date"> & Partial<Pick<StudentTask, "description" | "priority" | "category" | "completed">>;
export type TaskPatch = Partial<TaskInput>;

export interface SuggestedSubtask {
  title: string;
  description: string;
}

export interface AssignmentAnalysis {
  title: string;
  subject: string | null;
  description: string;
  dueDate: string | null;
  deadlineNeedsConfirmation: boolean;
  deadlineQuestion: string | null;
  deadlineEvidence: string | null;
  priority: "High" | "Medium" | "Low";
  subtasks: SuggestedSubtask[];
}

export interface Opportunity {
  id: number;
  title: string;
  description?: string | null;
  deadline?: string | null;
  category?: string | null;
  source?: string | null;
  eligibility?: string | null;
  location?: string | null;
  link?: string | null;
  saved: boolean;
  application_status: ApplicationStatus | null;
  updated_at?: string;
}

export type ApplicationStatus = "Interested" | "Applied" | "Shortlisted" | "Rejected" | "Selected";

export interface Scholarship {
  id: number;
  name: string;
  provider?: string | null;
  description?: string | null;
  amount?: string | null;
  deadline?: string | null;
  eligibility?: string | null;
  state?: string | null;
  link?: string | null;
  saved: boolean;
  application_status: ApplicationStatus | null;
  updated_at?: string;
}

export interface Integration {
  id: number;
  platform: string;
  status: string;
  platform_user_id?: string | null;
  permissions?: Array<{ name?: string; granted?: boolean }>;
  connected_at?: string;
}

export interface StudentNotification {
  id: number;


  title: string;
  message: string;
  type: string;
  read: boolean;
  created_at: string;
}

export interface DashboardFeedItem {
  id: number;
  title: string;
  description?: string | null;
  data_type?: string | null;
  source_platform?: string | null;
  fetched_at?: string | null;
  due_date?: string | null;
  category?: string | null;
  link?: string | null;
}

export interface EmailMessage {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  date: string;
  gmailMessageId: string;
}

export interface DashboardSummary {
  importantMessages: DashboardFeedItem[];
  collegeNotices: DashboardFeedItem[];
  pendingAssignments: DashboardFeedItem[];
  pendingDeadlines: DashboardFeedItem[];
  internshipOpportunities: DashboardFeedItem[];
  jobOpportunities: DashboardFeedItem[];
  savedResources: DashboardFeedItem[];
  githubActivity: DashboardFeedItem[];
  events: DashboardFeedItem[];
}

export interface DashboardPayload {
  userId: number;
  summary: DashboardSummary;
  integrations: Array<{ platform: string; data: DashboardFeedItem[] }>;
}

export interface ApiInfo {
  name: string;
  version: string;
  description: string;
  dataMode?: string;
}

export interface DashboardData {
  apiInfo?: ApiInfo;
  profile?: StudentProfile;
  dashboard?: DashboardPayload;
  assignments?: Assignment[];
  tasks?: StudentTask[];
  highPriorityTasks?: StudentTask[];
  opportunities?: Opportunity[];
  scholarships?: Scholarship[];
  savedOpportunities?: Opportunity[];
  savedScholarships?: Scholarship[];
  integrations?: Integration[];
  notifications?: StudentNotification[];
}
