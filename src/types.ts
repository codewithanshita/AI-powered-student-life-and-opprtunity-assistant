export type EligibilityStatus = "eligible" | "potentially-eligible" | "not-eligible" | "insufficient-information";

export type MatchCategory = "excellent" | "good" | "partial" | "low";

export interface StudentProfile {
  fullName: string;
  collegeUniversity: string;
  degree: string;
  branchFieldOfStudy: string;
  currentAcademicYear: number;
  graduationYear: number;
  cGPA: string | null;
  technicalSkills: string[];
  softSkills: string[];
  areasOfInterest: string[];
  preferredJobRoles: string[];
  preferredInternshipDomains: string[];
  preferredLocations: string[];
  workPreference: "remote" | "hybrid" | "onsite";
  relevantExperienceAndProjects: string[];
  certifications: string[];
}

export interface Opportunity {
  id: number;
  title: string;
  description: string;
  deadline: string | Date;
  category?: string;
  source?: string;
  eligibility?: string;
  location?: string;
  link?: string;
  created_at?: string;
  user_id?: number;
  saved?: boolean;
  application_status?: string;
}

export interface Scholarship {
  id: number;
  name: string;
  provider?: string;
  description: string;
  amount: string;
  deadline: string | Date;
  eligibility?: string;
  documents?: string;
  state?: string;
  category?: string;
  link?: string;
  created_at?: string;
  user_id?: number;
  saved?: boolean;
  application_status?: string;
}