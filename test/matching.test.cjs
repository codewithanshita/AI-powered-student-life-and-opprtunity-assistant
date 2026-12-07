const test = require("node:test");
const assert = require("node:assert/strict");
const {
  computeCompatibilityProfile,
  computeMatchScore,
} = require("../dist/matchingService.js");
const {
  validateOpportunityInput,
  validateScholarshipInput,
} = require("../dist/recordValidation.js");

test("matchingService scores opportunities based on skills, location, and deadline urgency", () => {
  const profile = computeCompatibilityProfile(1, [], [], {
    skills: ["python", "analytics"],
    categories: ["Data Science"],
    locationPreference: "boston",
  });

  const strongMatch = computeMatchScore(profile, {
    eligibility: "Undergraduate students",
    category: "Data Science",
    description: "Work on Python analytics projects.",
    location: "Boston, MA",
    deadline: new Date(Date.now() + 5 * 86400000),
  });

  const expiredWeakMatch = computeMatchScore(profile, {
    eligibility: "Minimum 3.5 GPA and good standing",
    category: "Sculpture",
    description: "Ceramics studio fellowship.",
    location: "Seattle, WA",
    deadline: new Date(Date.now() - 2 * 86400000),
  });

  assert.ok(strongMatch.overall > expiredWeakMatch.overall);
  assert.ok(strongMatch.skillsMatch > 60);
  assert.equal(strongMatch.locationMatch, 100);
  assert.equal(strongMatch.deadlineProximity, 95);
  assert.equal(expiredWeakMatch.deadlineProximity, 0);
});

test("opportunity and scholarship validation rejects missing required fields and invalid deadlines", () => {
  assert.equal(validateOpportunityInput({}, true).valid, false);
  assert.equal(validateOpportunityInput({ title: "Intern", deadline: "not-a-date" }, true).valid, false);
  assert.equal(validateOpportunityInput({ title: "Intern", deadline: "2026-12-20T00:00:00Z" }, true).valid, true);

  assert.equal(validateScholarshipInput({}, true).valid, false);
  assert.equal(validateScholarshipInput({ name: "Merit Award", deadline: "invalid" }, true).valid, false);
  assert.equal(validateScholarshipInput({ name: "Merit Award", deadline: "2026-12-20T00:00:00Z" }, true).valid, true);
});
