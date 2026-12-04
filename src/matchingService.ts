import type { Opportunity, Scholarship } from "./types";

export type MatchCategory = "excellent" | "good" | "partial" | "low";

export interface MatchResult {
  id: number;
  title: string;
  type: "opportunity" | "scholarship";
  matchScore: number;
  matchCategory: MatchCategory;
  eligibilityStatus: "eligible" | "potentially-eligible" | "not-eligible" | "insufficient-information";
  missingRequirements: string[];
  eligibilityReason: string;
  deadlineStatus: "expired" | "warning" | "good" | "upcoming";
  deadlineText: string;
  explanation: string;
  matchFactors: {
    skillsMatch: number;
    eligibilityMatch: number;
    locationMatch: number;
    deadlineProximity: number;
  };
}

export interface CompatibilityProfile {
  skills: string[];
  interests: string[];
  fieldOfStudy: string;
  locationPreference: string;
  detectedSkills: string[];
}

export function computeCompatibilityProfile(userId: number, opportunities: Opportunity[], scholarships: Scholarship[]): CompatibilityProfile {
  // In a real implementation, this would fetch user profile from DB
  // For now, return a default profile
  return {
    skills: [],
    interests: [],
    fieldOfStudy: "",
    locationPreference: "",
    detectedSkills: [],
  };
}

export function computeMatchScore(profile: CompatibilityProfile, opp: { eligibility: string | null; category: string | null; description: string | null; location: string | null; deadline: Date }): {
  overall: number;
  skillsMatch: number;
  eligibilityMatch: number;
  locationMatch: number;
  deadlineProximity: number;
} {
  // Default scores
  const overall = 50;
  const skillsMatch = 50;
  const eligibilityMatch = 50;
  const locationMatch = 50;
  const deadlineProximity = 50;

  return { overall, skillsMatch, eligibilityMatch, locationMatch, deadlineProximity };
}

export function matchCategoryFromScore(overall: number): MatchCategory {
  if (overall >= 80) return "excellent";
  if (overall >= 60) return "good";
  if (overall >= 40) return "partial";
  return "low";
}

export function assessEligibility(profile: CompatibilityProfile, eligibility: string | null): { eligible: boolean; missingRequirements: string[] } {
  if (!eligibility) return { eligible: false, missingRequirements: ["No eligibility requirements specified"] };

  const requirements = eligibility.toLowerCase();
  const missing: string[] = [];

  if (requirements.includes("gpa") || requirements.includes("grade")) {
    missing.push("GPA requirement not verified");
  }
  if (requirements.includes("program") || requirements.includes("enrolled")) {
    missing.push("Program enrollment not verified");
  }
  if (requirements.includes("standing")) {
    missing.push("Good standing not verified");
  }

  return { eligible: missing.length === 0, missingRequirements: missing };
}

export function deadlineStatus(deadline: Date): "expired" | "warning" | "good" | "upcoming" {
  const now = new Date();
  const diffDays = (deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);

  if (diffDays < 0) return "expired";
  if (diffDays < 7) return "warning";
  return "good";
}

export function generateMatchExplanation(overall: number, category: MatchCategory, eligibility: { eligible: boolean; missingRequirements: string[] }, dlStatus: "expired" | "warning" | "good" | "upcoming", skillsMatch: number, eligibilityMatch: number, locationMatch: number, deadlineProximity: number): string {
  const catLabel = category.toLowerCase();
  let explanation = `This ${catLabel} match indicates `;

  if (overall >= 80) {
    explanation += "strong alignment with your profile. ";
  } else if (overall >= 60) {
    explanation += "good alignment with your profile. ";
  } else if (overall >= 40) {
    explanation += "partial alignment with your profile. ";
  } else {
    explanation += "limited alignment with your profile. ";
  }

  if (eligibility.eligible) {
    explanation += "You meet the basic eligibility requirements. ";
  } else {
    explanation += `You may be missing some requirements: ${eligibility.missingRequirements.slice(0, 3).join(", ")}. `;
  }

  if (dlStatus === "expired") {
    explanation += "The deadline has passed.";
  } else if (dlStatus === "warning") {
    explanation += "The deadline is within 7 days - apply soon!";
  } else if (dlStatus === "good") {
    explanation += "You have plenty of time before the deadline.";
  } else {
    explanation += "The deadline has passed.";
  }

  return explanation;
}