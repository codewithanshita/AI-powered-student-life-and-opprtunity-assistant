const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.USE_MOCK_DATA = "true";
process.env.CLERK_PUBLISHABLE_KEY = "pk_test_Y2xlcmstZXhhbXBsZS5hY2NvdW50cy5kZXYk";
process.env.CLERK_SECRET_KEY = "sk_test_clerk_integration_test_only";
process.env.FRONTEND_URL = "http://127.0.0.1:5173";
process.env.GOOGLE_CLIENT_ID = "gmail-test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "gmail-test-client-secret";
process.env.GOOGLE_REDIRECT_URI = "http://127.0.0.1:5000/api/integrations/gmail/callback";
delete process.env.START_SERVER;

const clerkTokens = new Map();
const clerkUsers = new Map();

const fakeClerkClient = {
  async authenticateRequest(clerkRequest) {
    const authHeader = clerkRequest.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const claims = clerkTokens.get(token);
    if (!claims) {
      return {
        status: "signed-out",
        headers: new Headers(),
        toAuth: () => ({ isAuthenticated: false, userId: null, sessionId: null }),
      };
    }
    return {
      status: "signed-in",
      headers: new Headers(),
      toAuth: () => ({
        tokenType: "session_token",
        isAuthenticated: true,
        userId: claims.userId,
        sessionId: claims.sessionId,
      }),
    };
  },
  users: {
    async getUser(userId) {
      const user = clerkUsers.get(userId);
      if (!user) throw new Error(`Unknown Clerk user ${userId}`);
      return user;
    },
  },
};

const { createApp } = require("../dist/server.js");
const { listRecords } = require("../dist/mockRepository.js");

const app = createApp({ clerkClient: fakeClerkClient });
const origin = "http://127.0.0.1:5173";
let server;
let baseUrl;
let nextUserSeq = 1;

async function jsonRequest(path, { method = "GET", body, token, redirect } = {}) {
  const headers = { Origin: origin, Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(redirect ? { redirect } : {}),
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  return { response, payload };
}

async function signInAsClerkUser(label = "student") {
  nextUserSeq += 1;
  const clerkUserId = `user_test_${label}_${nextUserSeq}`;
  const email = `${label}.${Date.now()}.${nextUserSeq}@example.test`;
  const name = `Test ${label}`;
  const token = `clerk-token-${clerkUserId}`;
  clerkUsers.set(clerkUserId, {
    id: clerkUserId,
    firstName: "Test",
    lastName: label,
    username: label,
    primaryEmailAddressId: `idn_${nextUserSeq}`,
    emailAddresses: [{ id: `idn_${nextUserSeq}`, emailAddress: email }],
  });
  clerkTokens.set(token, { userId: clerkUserId, sessionId: `sess_${clerkUserId}` });
  const profile = await jsonRequest("/api/auth/me", { token });
  assert.equal(profile.response.status, 200, profile.payload.message);
  return { token, clerkUserId, email, name, user: profile.payload };
}

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("public health route works and private endpoints reject unauthenticated requests and cross-origin writes", async () => {
  const health = await jsonRequest("/api/health");
  assert.equal(health.response.status, 200);
  assert.equal(health.payload.status, "ok");

  const profile = await jsonRequest("/api/auth/me");
  assert.equal(profile.response.status, 401);
  const tasks = await jsonRequest("/api/tasks");
  assert.equal(tasks.response.status, 401);
  const ai = await jsonRequest("/api/ai/assignment-analysis", {
    method: "POST",
    body: { instructions: "Write a short report describing the lab experiment and its results." },
  });
  assert.equal(ai.response.status, 401);

  const invalidToken = await jsonRequest("/api/auth/me", { token: "invalid-token" });
  assert.equal(invalidToken.response.status, 401);

  const blocked = await fetch(`${baseUrl}/api/tasks`, {
    method: "POST",
    headers: { Origin: "https://untrusted.example", "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Blocked" }),
  });
  assert.equal(blocked.status, 403);
});

test("Clerk user provisioning creates and reuses a local user without exposing credentials", async () => {
  const account = await signInAsClerkUser("clerk-user");
  assert.equal(account.user.clerk_id, account.clerkUserId);
  assert.equal(account.user.email, account.email);
  assert.equal(Object.hasOwn(account.user, "password"), false);

  const secondRead = await jsonRequest("/api/auth/me", { token: account.token });
  assert.equal(secondRead.response.status, 200);
  assert.equal(secondRead.payload.id, account.user.id);
});

test("Gmail OAuth routes are mounted, user-scoped, and use the shared token store", async () => {
  const anonymousStatus = await jsonRequest("/api/integrations/gmail/status");
  assert.equal(anonymousStatus.response.status, 401);
  const callbackWithoutState = await jsonRequest("/api/integrations/gmail/callback");
  assert.equal(callbackWithoutState.response.status, 400);

  const account = await signInAsClerkUser("gmail");
  const status = await jsonRequest("/api/integrations/gmail/status", { token: account.token });
  assert.equal(status.response.status, 200);
  assert.equal(status.payload.configured, true);
  assert.equal(status.payload.connected, false);

  const connect = await jsonRequest("/api/integrations/gmail/connect", {
    token: account.token,
    redirect: "manual",
  });
  assert.equal(connect.response.status, 302);
  const authorizationUrl = new URL(connect.response.headers.get("location"));
  assert.equal(authorizationUrl.origin, "https://accounts.google.com");
  const state = authorizationUrl.searchParams.get("state");
  assert.ok(state);

  const originalFetch = global.fetch;
  global.fetch = async (input, init) => {
    const url = input instanceof URL ? input.toString() : String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return new Response(JSON.stringify({
        access_token: "test-access-token",
        refresh_token: "test-refresh-token",
        expires_in: 3600,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return originalFetch(input, init);
  };
  try {
    const callback = await jsonRequest(
      `/api/integrations/gmail/callback?code=test-code&state=${encodeURIComponent(state)}`,
      { redirect: "manual" },
    );
    assert.equal(callback.response.status, 302);
    assert.equal(new URL(callback.response.headers.get("location")).searchParams.get("gmail"), "connected");

    const connected = await jsonRequest("/api/integrations/gmail/status", { token: account.token });
    assert.equal(connected.payload.connected, true);
    assert.equal(Object.hasOwn(connected.payload, "access_token"), false);

    const disconnected = await jsonRequest("/api/integrations/gmail/disconnect", {
      method: "DELETE",
      token: account.token,
    });
    assert.equal(disconnected.response.status, 200);
    const afterDisconnect = await jsonRequest("/api/integrations/gmail/status", { token: account.token });
    assert.equal(afterDisconnect.payload.connected, false);
  } finally {
    global.fetch = originalFetch;
  }
});

test("AI analysis reports missing provider configuration and never saves tasks automatically", async () => {
  const account = await signInAsClerkUser("ai-config");
  const before = await jsonRequest("/api/tasks", { token: account.token });
  const tooShort = await jsonRequest("/api/ai/assignment-analysis", {
    method: "POST", token: account.token, body: { instructions: "too short" },
  });
  assert.equal(tooShort.response.status, 400);
  const tooLong = await jsonRequest("/api/ai/assignment-analysis", {
    method: "POST", token: account.token, body: { instructions: "x".repeat(10_001) },
  });
  assert.equal(tooLong.response.status, 400);
  const keys = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    const result = await jsonRequest("/api/ai/assignment-analysis", {
      method: "POST",
      token: account.token,
      body: { instructions: "Write a short report describing the lab experiment and its results." },
    });
    assert.equal(result.response.status, 503);
    assert.equal(result.payload.code, "AI_NOT_CONFIGURED");
    assert.match(result.payload.message, /AI_API_KEY and AI_MODEL/);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
  const after = await jsonRequest("/api/tasks", { token: account.token });
  assert.equal(after.payload.length, before.payload.length);
});

test("successful AI analysis returns a reviewable draft but does not create tasks", async () => {
  const account = await signInAsClerkUser("ai-review");
  const before = await jsonRequest("/api/tasks", { token: account.token });
  const keys = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const testOnlyModelResponse = {
    title: "Plant growth report",
    subject: "Biology",
    description: "Compare plant growth groups and summarize the results.",
    dueDate: null,
    deadlineNeedsConfirmation: true,
    deadlineQuestion: "What is the confirmed due date?",
    deadlineEvidence: null,
    priority: "Medium",
    subtasks: [
      { title: "Review the observations", description: "Organize the recorded measurements." },
      { title: "Draft the report", description: "Summarize methods and results." },
    ],
  };

  try {
    process.env.AI_API_KEY = "test-only-key";
    process.env.AI_MODEL = "test-only-model";
    process.env.AI_BASE_URL = "http://localhost/test-provider/v1";
    global.fetch = async (input, init) => {
      const requestUrl = input instanceof URL ? input.toString() : typeof input === "string" ? input : input.url;
      if (requestUrl === "http://localhost/test-provider/v1/chat/completions") {
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(testOnlyModelResponse) } }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return originalFetch(input, init);
    };

    const result = await jsonRequest("/api/ai/assignment-analysis", {
      method: "POST",
      token: account.token,
      body: { instructions: "Write a biology report that compares two plant growth groups and summarizes the results." },
    });
    assert.equal(result.response.status, 200, result.payload.message);
    assert.equal(result.payload.analysis.title, "Plant growth report");
    assert.equal(result.payload.analysis.dueDate, null);
    assert.equal(result.payload.analysis.deadlineNeedsConfirmation, true);
    assert.equal(result.payload.analysis.subtasks.length, 2);
    assert.equal(Object.prototype.hasOwnProperty.call(result.payload, "apiKey"), false);
  } finally {
    global.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }

  const after = await jsonRequest("/api/tasks", { token: account.token });
  assert.equal(after.payload.length, before.payload.length, "analysis must only return suggestions; it must not save tasks");
});

test("profile updates persist and notifications remain private with durable read state", async () => {
  const owner = await signInAsClerkUser("profile-owner");
  const other = await signInAsClerkUser("profile-other");

  const update = await jsonRequest("/api/auth/me", {
    method: "PUT", token: owner.token, body: { name: "Updated Student Name" },
  });
  assert.equal(update.response.status, 200);
  assert.equal(update.payload.name, "Updated Student Name");
  const profile = await jsonRequest("/api/auth/me", { token: owner.token });
  assert.equal(profile.payload.name, "Updated Student Name");

  const ownerNotifications = await jsonRequest("/api/notifications", { token: owner.token });
  const otherNotifications = await jsonRequest("/api/notifications", { token: other.token });
  assert.equal(ownerNotifications.response.status, 200);
  assert.equal(ownerNotifications.payload.length, 1);
  assert.equal(otherNotifications.payload.length, 1);
  assert.notEqual(ownerNotifications.payload[0].id, otherNotifications.payload[0].id);

  const read = await jsonRequest(`/api/notifications/${ownerNotifications.payload[0].id}/read`, {
    method: "PUT", token: owner.token, body: {},
  });
  assert.equal(read.response.status, 200);
  assert.equal(read.payload.read, true);
  const refreshed = await jsonRequest("/api/notifications", { token: owner.token });
  assert.equal(refreshed.payload[0].read, true);
  const otherStillUnread = await jsonRequest("/api/notifications", { token: other.token });
  assert.equal(otherStillUnread.payload[0].read, false);

  const crossUserRead = await jsonRequest(`/api/notifications/${ownerNotifications.payload[0].id}/read`, {
    method: "PUT", token: other.token, body: {},
  });
  assert.equal(crossUserRead.response.status, 404);
});

test("users cannot read, update, or delete another account's tasks", async () => {
  const firstUser = await signInAsClerkUser("owner");
  const secondUser = await signInAsClerkUser("visitor");
  const task = await jsonRequest("/api/tasks", {
    method: "POST",
    token: firstUser.token,
    body: {
      title: "Private advising follow-up",
      description: "Only the owner should see this item.",
      due_date: new Date(Date.now() + 86400000).toISOString(),
      priority: "High",
      user_id: 1,
    },
  });
  assert.equal(task.response.status, 201);
  assert.equal(task.payload.user_id, firstUser.user.id);
  assert.notEqual(task.payload.user_id, 1);

  const ownerTasks = await jsonRequest("/api/tasks", { token: firstUser.token });
  assert.ok(ownerTasks.payload.some((item) => item.id === task.payload.id));
  const otherTasks = await jsonRequest("/api/tasks", { token: secondUser.token });
  assert.ok(Array.isArray(otherTasks.payload));
  assert.equal(otherTasks.payload.some((item) => item.title === "Private advising follow-up"), false);

  const update = await jsonRequest(`/api/tasks/${task.payload.id}`, {
    method: "PUT",
    token: secondUser.token,
    body: { title: "Attempted change", completed: true },
  });
  assert.equal(update.response.status, 404);

  const remove = await jsonRequest(`/api/tasks/${task.payload.id}`, {
    method: "DELETE",
    token: secondUser.token,
  });
  assert.equal(remove.response.status, 404);
  assert.ok(listRecords("tasks", "due_date", "asc", firstUser.user.id).some((item) => item.id === task.payload.id));
});

test("assignments and tasks support validated CRUD and persist across mock API reads", async () => {
  const account = await signInAsClerkUser("crud");
  const ownerId = account.user.id;
  const dueDate = new Date(Date.now() + 2 * 86400000).toISOString();

  const createdAssignment = await jsonRequest("/api/assignments", {
    method: "POST",
    token: account.token,
    body: { title: "First draft", category: "Biology", description: "Read chapter 4", due_date: dueDate, user_id: 999 },
  });
  assert.equal(createdAssignment.response.status, 201);
  assert.equal(createdAssignment.payload.user_id, ownerId);
  assert.equal(createdAssignment.payload.category, "Biology");
  assert.equal(createdAssignment.payload.completed, false);

  const assignmentRead = await jsonRequest("/api/assignments", { token: account.token });
  assert.ok(assignmentRead.payload.some((item) => item.id === createdAssignment.payload.id));
  const changedDueDate = new Date(Date.now() + 5 * 86400000).toISOString();
  const editedAssignment = await jsonRequest(`/api/assignments/${createdAssignment.payload.id}`, {
    method: "PUT",
    token: account.token,
    body: { title: "Final draft", category: "Cell Biology", description: "Include diagrams", due_date: changedDueDate, completed: true },
  });
  assert.equal(editedAssignment.response.status, 200);
  assert.equal(editedAssignment.payload.title, "Final draft");
  assert.equal(editedAssignment.payload.category, "Cell Biology");
  assert.equal(editedAssignment.payload.completed, true);
  const persistedAssignment = await jsonRequest("/api/assignments", { token: account.token });
  assert.ok(persistedAssignment.payload.some((item) => item.id === createdAssignment.payload.id && item.completed));

  const pendingAssignment = await jsonRequest(`/api/assignments/${createdAssignment.payload.id}`, {
    method: "PUT", token: account.token, body: { completed: false },
  });
  assert.equal(pendingAssignment.payload.completed, false);
  const removedAssignment = await jsonRequest(`/api/assignments/${createdAssignment.payload.id}`, {
    method: "DELETE", token: account.token,
  });
  assert.equal(removedAssignment.response.status, 200);
  assert.equal((await jsonRequest("/api/assignments", { token: account.token })).payload.some((item) => item.id === createdAssignment.payload.id), false);

  const createdTask = await jsonRequest("/api/tasks", {
    method: "POST",
    token: account.token,
    body: { title: "Study outline", category: "Exam prep", description: "Review notes", due_date: dueDate, priority: "High", user_id: 999 },
  });
  assert.equal(createdTask.response.status, 201);
  assert.equal(createdTask.payload.user_id, ownerId);
  const taskRead = await jsonRequest("/api/tasks", { token: account.token });
  assert.ok(taskRead.payload.some((item) => item.id === createdTask.payload.id));
  const editedTask = await jsonRequest(`/api/tasks/${createdTask.payload.id}`, {
    method: "PUT",
    token: account.token,
    body: { title: "Revised study outline", priority: "Medium", completed: true },
  });
  assert.equal(editedTask.response.status, 200);
  assert.equal(editedTask.payload.title, "Revised study outline");
  assert.equal(editedTask.payload.priority, "Medium");
  assert.equal(editedTask.payload.completed, true);
  assert.ok((await jsonRequest("/api/tasks", { token: account.token })).payload.some((item) => item.id === createdTask.payload.id && item.completed));

  const reopenedTask = await jsonRequest(`/api/tasks/${createdTask.payload.id}`, {
    method: "PUT", token: account.token, body: { completed: false },
  });
  assert.equal(reopenedTask.payload.completed, false);
  const deletedTask = await jsonRequest(`/api/tasks/${createdTask.payload.id}`, { method: "DELETE", token: account.token });
  assert.equal(deletedTask.response.status, 200);
  assert.equal((await jsonRequest("/api/tasks", { token: account.token })).payload.some((item) => item.id === createdTask.payload.id), false);

  const invalidAssignment = await jsonRequest("/api/assignments", {
    method: "POST", token: account.token, body: { title: "Missing date" },
  });
  assert.equal(invalidAssignment.response.status, 400);
  const invalidTask = await jsonRequest("/api/tasks", {
    method: "POST", token: account.token, body: { title: "Wrong priority", due_date: dueDate, priority: "Urgent" },
  });
  assert.equal(invalidTask.response.status, 400);
  const invalidPatch = await jsonRequest("/api/tasks/1", {
    method: "PUT", token: account.token, body: { completed: "yes" },
  });
  assert.equal(invalidPatch.response.status, 400);
});

test("assignments, opportunities, scholarships, integrations, and dashboards are account-specific", async () => {
  const owner = await signInAsClerkUser("private-owner");
  const other = await signInAsClerkUser("private-other");
  const ownerId = owner.user.id;

  const privateAssignment = await jsonRequest("/api/assignments", {
    method: "POST",
    token: owner.token,
    body: { title: "Private assignment", due_date: new Date(Date.now() + 86400000).toISOString() },
  });
  const privateOpportunity = await jsonRequest("/api/opportunities", {
    method: "POST",
    token: owner.token,
    body: { title: "Private internship", deadline: new Date(Date.now() + 86400000).toISOString() },
  });
  const privateScholarship = await jsonRequest("/api/scholarships", {
    method: "POST",
    token: owner.token,
    body: { name: "Private award", deadline: new Date(Date.now() + 86400000).toISOString() },
  });
  const privateIntegration = await jsonRequest("/api/integrations/connect", {
    method: "POST",
    token: owner.token,
    body: { platform: "Google Classroom", accessToken: "not-stored-in-mock", refreshToken: "not-stored-in-mock" },
  });
  for (const result of [privateAssignment, privateOpportunity, privateScholarship, privateIntegration]) {
    assert.ok(result.response.status === 200 || result.response.status === 201, result.payload.message);
  }
  assert.equal(privateAssignment.payload.user_id, ownerId);
  assert.equal(privateOpportunity.payload.user_id, ownerId);
  assert.equal(privateScholarship.payload.user_id, ownerId);
  assert.equal(Object.hasOwn(privateIntegration.payload.integration, "access_token"), false);
  assert.equal(privateIntegration.payload.integration.status, "oauth_required");
  assert.match(privateIntegration.payload.message, /No real account was connected/);
  const unsupportedIntegration = await jsonRequest("/api/integrations/connect", {
    method: "POST", token: owner.token, body: { platform: "Private test connector" },
  });
  assert.equal(unsupportedIntegration.response.status, 400);

  const otherAssignments = await jsonRequest("/api/assignments", { token: other.token });
  assert.equal(otherAssignments.response.status, 200);
  assert.equal(otherAssignments.payload.length, 0, "private assignments must not be visible to another account");
  const otherOpportunities = await jsonRequest("/api/opportunities", { token: other.token });
  assert.equal(otherOpportunities.response.status, 200);
  assert.equal(otherOpportunities.payload.some((item) => item.title === "Private internship"), false);
  assert.ok(otherOpportunities.payload.every((item) => !item.saved && item.application_status === null));
  const otherScholarships = await jsonRequest("/api/scholarships", { token: other.token });
  assert.equal(otherScholarships.response.status, 200);
  assert.equal(otherScholarships.payload.some((item) => item.name === "Private award"), false);
  assert.ok(otherScholarships.payload.every((item) => !item.saved && item.application_status === null));
  const attemptedAssignmentEdit = await jsonRequest(`/api/assignments/${privateAssignment.payload.id}`, {
    method: "PUT", token: other.token, body: { title: "Not yours" },
  });
  assert.equal(attemptedAssignmentEdit.response.status, 404);
  const attemptedAssignmentDelete = await jsonRequest(`/api/assignments/${privateAssignment.payload.id}`, {
    method: "DELETE", token: other.token,
  });
  assert.equal(attemptedAssignmentDelete.response.status, 404);
  const ownerStillHasAssignment = await jsonRequest("/api/assignments", { token: owner.token });
  assert.ok(ownerStillHasAssignment.payload.some((item) => item.id === privateAssignment.payload.id));

  const otherIntegrations = await jsonRequest("/api/integrations", { token: other.token });
  assert.deepEqual(otherIntegrations.payload.integrations, []);
  const otherDashboard = await jsonRequest("/api/dashboard", { token: other.token });
  assert.deepEqual(otherDashboard.payload.integrations, []);
  assert.deepEqual(otherDashboard.payload.summary.pendingDeadlines, []);
});

test("opportunity and scholarship tracking is user-specific, filterable, and persistent across mock reads", async () => {
  const owner = await signInAsClerkUser("catalog-owner");
  const other = await signInAsClerkUser("catalog-other");
  const opportunitiesBefore = await jsonRequest("/api/opportunities", { token: owner.token });
  const scholarshipsBefore = await jsonRequest("/api/scholarships", { token: owner.token });
  assert.ok(opportunitiesBefore.payload.length >= 4);
  assert.ok(scholarshipsBefore.payload.length >= 3);

  const internship = opportunitiesBefore.payload.find((item) => item.category === "Internship");
  const hackathon = opportunitiesBefore.payload.find((item) => item.category === "Hackathon");
  const scholarship = scholarshipsBefore.payload.find((item) => item.provider);
  assert.ok(internship);
  assert.ok(hackathon);
  assert.ok(scholarship);
  assert.ok(internship.eligibility);
  assert.ok(internship.location);
  assert.ok(scholarship.provider);

  const savedOpportunity = await jsonRequest(`/api/opportunities/${internship.id}/tracking`, {
    method: "PUT", token: owner.token, body: { saved: true },
  });
  assert.equal(savedOpportunity.response.status, 200);
  assert.equal(savedOpportunity.payload.saved, true);
  const opportunityApplied = await jsonRequest(`/api/opportunities/${internship.id}/tracking`, {
    method: "PUT", token: owner.token, body: { application_status: "Applied" },
  });
  assert.equal(opportunityApplied.payload.application_status, "Applied");

  const savedScholarship = await jsonRequest(`/api/scholarships/${scholarship.id}/tracking`, {
    method: "PUT", token: owner.token, body: { saved: true, application_status: "Shortlisted" },
  });
  assert.equal(savedScholarship.response.status, 200);
  assert.equal(savedScholarship.payload.saved, true);
  assert.equal(savedScholarship.payload.application_status, "Shortlisted");

  const ownerCatalogAfterRefresh = await jsonRequest("/api/opportunities", { token: owner.token });
  const persistedInternship = ownerCatalogAfterRefresh.payload.find((item) => item.id === internship.id);
  assert.equal(persistedInternship.saved, true);
  assert.equal(persistedInternship.application_status, "Applied");
  const persistedScholarship = (await jsonRequest("/api/scholarships", { token: owner.token })).payload.find((item) => item.id === scholarship.id);
  assert.equal(persistedScholarship.saved, true);
  assert.equal(persistedScholarship.application_status, "Shortlisted");

  const otherCatalog = await jsonRequest("/api/opportunities", { token: other.token });
  const otherInternship = otherCatalog.payload.find((item) => item.id === internship.id);
  assert.equal(otherInternship.saved, false);
  assert.equal(otherInternship.application_status, null);
  const otherScholarship = (await jsonRequest("/api/scholarships", { token: other.token })).payload.find((item) => item.id === scholarship.id);
  assert.equal(otherScholarship.saved, false);
  assert.equal(otherScholarship.application_status, null);

  const invalidStatus = await jsonRequest(`/api/opportunities/${internship.id}/tracking`, {
    method: "PUT", token: owner.token, body: { application_status: "Guaranteed" },
  });
  assert.equal(invalidStatus.response.status, 400);
  const unknownOpportunity = await jsonRequest("/api/opportunities/999999/tracking", {
    method: "PUT", token: owner.token, body: { saved: true },
  });
  assert.equal(unknownOpportunity.response.status, 404);

  const removedOpportunity = await jsonRequest(`/api/opportunities/${internship.id}/tracking`, {
    method: "PUT", token: owner.token, body: { saved: false },
  });
  assert.equal(removedOpportunity.response.status, 200);
  const removedScholarship = await jsonRequest(`/api/scholarships/${scholarship.id}/tracking`, {
    method: "PUT", token: owner.token, body: { saved: false },
  });
  assert.equal(removedScholarship.response.status, 200);
  assert.equal((await jsonRequest("/api/opportunities", { token: owner.token })).payload.find((item) => item.id === internship.id).saved, false);
  assert.equal((await jsonRequest("/api/scholarships", { token: owner.token })).payload.find((item) => item.id === scholarship.id).saved, false);

  const upcoming = ownerCatalogAfterRefresh.payload.filter((item) => item.saved && new Date(item.deadline).getTime() >= Date.now());
  assert.ok(upcoming.some((item) => item.id === internship.id));
  assert.equal(ownerCatalogAfterRefresh.payload.filter((item) => item.category === "Hackathon").length, 1);
});
