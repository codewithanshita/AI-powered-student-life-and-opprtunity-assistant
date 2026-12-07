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

export interface ProfileSignals {
  skills?: string[];
  interests?: string[];
  fieldOfStudy?: string;
  locationPreference?: string;
  categories?: string[];
}

function tokenize(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3);
}

export function computeCompatibilityProfile(
  _userId: number,
  _opportunities: Opportunity[],
  _scholarships: Scholarship[],
  signals: ProfileSignals = {},
): CompatibilityProfile {
  const skills = (signals.skills || []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const interests = (signals.interests || []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const detectedSkills = Array.from(
    new Set((signals.categories || []).flatMap((category) => tokenize(category))),
  );
  return {
    skills,
    interests,
    fieldOfStudy: signals.fieldOfStudy?.trim().toLowerCase() || "",
    locationPreference: signals.locationPreference?.trim().toLowerCase() || "",
    detectedSkills,
  };
}

function scoreDeadlineProximity(deadline: Date): number {
  if (!Number.isFinite(deadline.getTime())) return 50;
  const diffDays = (deadline.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return 0;
  if (diffDays <= 7) return 95;
  if (diffDays <= 21) return 85;
  if (diffDays <= 45) return 70;
  return 55;
}

function scoreSkillsOverlap(
  profile: CompatibilityProfile,
  opp: { eligibility: string | null; category: string | null; description: string | null },
): number {
  const userTerms = new Set([
    ...profile.skills,
    ...profile.interests,
    ...profile.detectedSkills,
    ...tokenize(profile.fieldOfStudy),
  ]);
  if (userTerms.size === 0) return 60;

  const targetTerms = new Set([
    ...tokenize(opp.category),
    ...tokenize(opp.description),
    ...tokenize(opp.eligibility),
  ]);
  if (targetTerms.size === 0) return 50;

  let matches = 0;
  for (const term of userTerms) {
    if (targetTerms.has(term)) matches += 1;
  }
  const ratio = matches / Math.min(userTerms.size, 4);
  return Math.min(100, Math.round(45 + ratio * 55));
}

function scoreLocationFit(profile: CompatibilityProfile, location: string | null): number {
  if (!location) return 70;
  const loc = location.trim().toLowerCase();
  if (!loc || loc.includes("all states") || loc.includes("online") || loc.includes("remote") || loc.includes("campus")) {
    return 90;
  }
  if (profile.locationPreference && loc.includes(profile.locationPreference)) {
    return 100;
  }
  return profile.locationPreference ? 45 : 70;
}

export function computeMatchScore(
  profile: CompatibilityProfile,
  opp: { eligibility: string | null; category: string | null; description: string | null; location: string | null; deadline: Date },
): {
  overall: number;
  skillsMatch: number;
  eligibilityMatch: number;
  locationMatch: number;
  deadlineProximity: number;
} {
  const skillsMatch = scoreSkillsOverlap(profile, opp);
  const eligibility = assessEligibility(profile, opp.eligibility);
  const eligibilityMatch = eligibility.eligible
    ? 95
    : Math.max(40, 85 - eligibility.missingRequirements.length * 15);
  const locationMatch = scoreLocationFit(profile, opp.location);
  const deadlineProximity = scoreDeadlineProximity(opp.deadline);

  const overall = deadlineProximity === 0
    ? Math.round(skillsMatch * 0.35 + eligibilityMatch * 0.25 + locationMatch * 0.15)
    : Math.round(
        skillsMatch * 0.35 +
        eligibilityMatch * 0.25 +
        locationMatch * 0.15 +
        deadlineProximity * 0.25,
      );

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
  if ((requirements.includes("program") || requirements.includes("enrolled")) && !profile.fieldOfStudy) {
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

export function generateMatchExplanation(
  overall: number,
  category: MatchCategory,
  eligibility: { eligible: boolean; missingRequirements: string[] },
  dlStatus: "expired" | "warning" | "good" | "upcoming",
  _skillsMatch: number,
  _eligibilityMatch: number,
  _locationMatch: number,
  _deadlineProximity: number,
): string {
  const catLabel = category.toLowerCase();
  let explanation = `This ${catLabel} match (${overall}%) indicates `;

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
