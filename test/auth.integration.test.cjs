const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");

process.env.NODE_ENV = "test";
process.env.USE_MOCK_DATA = "true";
process.env.JWT_SECRET = "integration-tests-only-secret-not-for-real-users";
process.env.FRONTEND_URL = "http://127.0.0.1:5173";
process.env.GOOGLE_SIGNIN_CLIENT_ID = "google-signin-test-client-id";
process.env.GOOGLE_CLIENT_ID = "gmail-test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "gmail-test-client-secret";
process.env.GOOGLE_REDIRECT_URI = "http://127.0.0.1:5000/api/integrations/gmail/callback";
delete process.env.START_SERVER;

const { OAuth2Client } = require("google-auth-library");
const googleTokens = new Map();
const originalGoogleVerifyIdToken = OAuth2Client.prototype.verifyIdToken;
OAuth2Client.prototype.verifyIdToken = async function ({ idToken, audience }) {
  if (audience !== process.env.GOOGLE_SIGNIN_CLIENT_ID) throw new Error("Unexpected Google token audience.");
  const payload = googleTokens.get(idToken);
  if (!payload) throw new Error("Invalid test Google ID token.");
  return { getPayload: () => ({ ...payload }) };
};

const { app } = require("../dist/server.js");
const { findMockUserByEmail, listRecords } = require("../dist/mockRepository.js");

const origin = "http://127.0.0.1:5173";
let server;
let baseUrl;
let nextEmail = 1;

async function jsonRequest(path, { method = "GET", body, cookie, redirect } = {}) {
  const headers = { Origin: origin, Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(redirect ? { redirect } : {}),
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  const setCookie = response.headers.getSetCookie?.()[0] || response.headers.get("set-cookie") || "";
  return { response, payload, setCookie };
}

function createCredentials(label = "student") {
  nextEmail += 1;
  return {
    name: `Test ${label}`,
    email: `${label}.${Date.now()}.${nextEmail}@example.test`,
    password: `SafePass-${label}-${nextEmail}!`,
  };
}

function createGoogleCredential(email, overrides = {}) {
  const token = `test-google-token-${Date.now()}-${Math.random()}`;
  googleTokens.set(token, {
    iss: "https://accounts.google.com",
    aud: process.env.GOOGLE_SIGNIN_CLIENT_ID,
    exp: Math.floor(Date.now() / 1000) + 3600,
    email,
    email_verified: true,
    sub: `google-sub-${token}`,
    name: "Google Test Student",
    ...overrides,
  });
  return token;
}

function cookieValue(setCookie) {
  assert.match(setCookie, /^student_session=/);
  return setCookie.split(";")[0];
}

async function register(details) {
  const result = await jsonRequest("/api/auth/register", { method: "POST", body: details });
  assert.equal(result.response.status, 201, result.payload.message);
  return { ...result, cookie: cookieValue(result.setCookie) };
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
  OAuth2Client.prototype.verifyIdToken = originalGoogleVerifyIdToken;
});

test("private endpoints reject unauthenticated requests and cross-origin writes", async () => {
  const profile = await jsonRequest("/api/auth/me");
  assert.equal(profile.response.status, 401);
  const tasks = await jsonRequest("/api/tasks");
  assert.equal(tasks.response.status, 401);
  const ai = await jsonRequest("/api/ai/assignment-analysis", {
    method: "POST",
    body: { instructions: "Write a short report describing the lab experiment and its results." },
  });
  assert.equal(ai.response.status, 401);

  const blocked = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { Origin: "https://untrusted.example", "Content-Type": "application/json" },
    body: JSON.stringify({ email: "someone@example.test", password: "not-a-real-password" }),
  });
  assert.equal(blocked.status, 403);
});

test("Gmail OAuth routes are mounted, user-scoped, and use the shared token store", async () => {
  const anonymousStatus = await jsonRequest("/api/integrations/gmail/status");
  assert.equal(anonymousStatus.response.status, 401);
  const callbackWithoutState = await jsonRequest("/api/integrations/gmail/callback");
  assert.equal(callbackWithoutState.response.status, 400);

  const account = await register(createCredentials("gmail"));
  const status = await jsonRequest("/api/integrations/gmail/status", { cookie: account.cookie });
  assert.equal(status.response.status, 200);
  assert.equal(status.payload.configured, true);
  assert.equal(status.payload.connected, false);

  const connect = await jsonRequest("/api/integrations/gmail/connect", {
    cookie: account.cookie,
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

    const connected = await jsonRequest("/api/integrations/gmail/status", { cookie: account.cookie });
    assert.equal(connected.payload.connected, true);
    assert.equal(Object.hasOwn(connected.payload, "access_token"), false);

    const disconnected = await jsonRequest("/api/integrations/gmail/disconnect", {
      method: "DELETE",
      cookie: account.cookie,
    });
    assert.equal(disconnected.response.status, 200);
    const afterDisconnect = await jsonRequest("/api/integrations/gmail/status", { cookie: account.cookie });
    assert.equal(afterDisconnect.payload.connected, false);
  } finally {
    global.fetch = originalFetch;
  }
});

test("AI analysis reports missing provider configuration and never saves tasks automatically", async () => {
  const account = await register(createCredentials("ai-config"));
  const before = await jsonRequest("/api/tasks", { cookie: account.cookie });
  const tooShort = await jsonRequest("/api/ai/assignment-analysis", {
    method: "POST", cookie: account.cookie, body: { instructions: "too short" },
  });
  assert.equal(tooShort.response.status, 400);
  const tooLong = await jsonRequest("/api/ai/assignment-analysis", {
    method: "POST", cookie: account.cookie, body: { instructions: "x".repeat(10_001) },
  });
  assert.equal(tooLong.response.status, 400);
  const keys = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    const result = await jsonRequest("/api/ai/assignment-analysis", {
      method: "POST",
      cookie: account.cookie,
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
  const after = await jsonRequest("/api/tasks", { cookie: account.cookie });
  assert.equal(after.payload.length, before.payload.length);
});

test("successful AI analysis returns a reviewable draft but does not create tasks", async () => {
  const account = await register(createCredentials("ai-review"));
  const before = await jsonRequest("/api/tasks", { cookie: account.cookie });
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
      cookie: account.cookie,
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

  const after = await jsonRequest("/api/tasks", { cookie: account.cookie });
  assert.equal(after.payload.length, before.payload.length, "analysis must only return suggestions; it must not save tasks");
});

test("registration stores a bcrypt hash and returns no credential material", async () => {
  const details = createCredentials("hash");
  const result = await register(details);
  assert.equal(result.payload.user.name, details.name);
  assert.equal(result.payload.user.email, details.email);
  assert.equal(Object.hasOwn(result.payload, "token"), false);
  assert.equal(Object.hasOwn(result.payload.user, "password"), false);
  assert.match(result.setCookie, /HttpOnly/i);
  assert.match(result.setCookie, /SameSite=Lax/i);

  const storedUser = findMockUserByEmail(details.email);
  assert.ok(storedUser.password.startsWith("$2"));
  assert.notEqual(storedUser.password, details.password);
  assert.equal(await bcrypt.compare(details.password, storedUser.password), true);

  const duplicate = await jsonRequest("/api/auth/register", { method: "POST", body: { ...details, email: details.email.toUpperCase() } });
  assert.equal(duplicate.response.status, 409);
});

test("login rejects incorrect passwords and issues an HttpOnly cookie on success", async () => {
  const details = createCredentials("login");
  await register(details);

  const incorrect = await jsonRequest("/api/auth/login", { method: "POST", body: { email: details.email, password: "DefinitelyWrong-123!" } });
  assert.equal(incorrect.response.status, 401);
  assert.equal(Object.hasOwn(incorrect.payload, "token"), false);

  const successful = await jsonRequest("/api/auth/login", { method: "POST", body: { email: details.email, password: details.password } });
  assert.equal(successful.response.status, 200);
  assert.equal(successful.payload.user.email, details.email);
  assert.equal(Object.hasOwn(successful.payload, "token"), false);
  assert.match(successful.setCookie, /HttpOnly/i);
  const cookie = cookieValue(successful.setCookie);
  const profile = await jsonRequest("/api/auth/me", { cookie });
  assert.equal(profile.response.status, 200);
  assert.equal(profile.payload.email, details.email);
});

test("Google sign-in verifies a credential and creates a mock user with the normal session", async () => {
  const email = `google.new.${Date.now()}@example.test`;
  const credential = createGoogleCredential(email);
  const result = await jsonRequest("/api/auth/google", { method: "POST", body: { credential, email: "attacker@example.test", name: "Untrusted Name" } });

  assert.equal(result.response.status, 200, result.payload.message);
  assert.equal(result.payload.user.email, email);
  assert.equal(result.payload.user.name, "Google Test Student");
  assert.equal(Object.hasOwn(result.payload, "token"), false);
  assert.equal(Object.hasOwn(result.payload.user, "password"), false);
  assert.match(result.setCookie, /HttpOnly/i);

  const storedUser = findMockUserByEmail(email);
  assert.ok(storedUser.password.startsWith("$2"));
  const profile = await jsonRequest("/api/auth/me", { cookie: cookieValue(result.setCookie) });
  assert.equal(profile.response.status, 200);
  assert.equal(profile.payload.email, email);
});

test("Google sign-in rejects missing, invalid, expired, wrong-audience, and unverified credentials", async () => {
  const missing = await jsonRequest("/api/auth/google", { method: "POST", body: {} });
  assert.equal(missing.response.status, 400);

  const invalid = await jsonRequest("/api/auth/google", { method: "POST", body: { credential: "invalid-token" } });
  assert.equal(invalid.response.status, 401);

  const cases = [
    { exp: Math.floor(Date.now() / 1000) - 60 },
    { aud: "another-google-client-id" },
    { email_verified: false },
  ];
  for (const claims of cases) {
    const credential = createGoogleCredential(`bad.${Date.now()}.${Math.random()}@example.test`, claims);
    const result = await jsonRequest("/api/auth/google", { method: "POST", body: { credential } });
    assert.equal(result.response.status, 401);
    assert.equal(Object.hasOwn(result.payload, "user"), false);
  }
});

test("Google sign-in reuses an existing account and prevents duplicate mock accounts", async () => {
  const details = createCredentials("google-existing");
  await register(details);
  const existingCredential = createGoogleCredential(details.email.toUpperCase());
  const existing = await jsonRequest("/api/auth/google", { method: "POST", body: { credential: existingCredential } });
  assert.equal(existing.response.status, 200, existing.payload.message);
  assert.equal(existing.payload.user.email, details.email);
  assert.equal(existing.payload.user.id, findMockUserByEmail(details.email).id);

  const duplicateEmail = `google.race.${Date.now()}@example.test`;
  const duplicateCredential = createGoogleCredential(duplicateEmail);
  const results = await Promise.all([
    jsonRequest("/api/auth/google", { method: "POST", body: { credential: duplicateCredential } }),
    jsonRequest("/api/auth/google", { method: "POST", body: { credential: duplicateCredential } }),
  ]);
  assert.deepEqual(results.map((result) => result.response.status), [200, 200]);
  assert.equal(results[0].payload.user.id, results[1].payload.user.id);
  assert.equal(findMockUserByEmail(duplicateEmail).id, results[0].payload.user.id);
});

test("Google sign-in reports missing server configuration without creating a session", async () => {
  const previousClientId = process.env.GOOGLE_SIGNIN_CLIENT_ID;
  delete process.env.GOOGLE_SIGNIN_CLIENT_ID;
  try {
    const result = await jsonRequest("/api/auth/google", {
      method: "POST",
      body: { credential: createGoogleCredential(`google.config.${Date.now()}@example.test`) },
    });
    assert.equal(result.response.status, 503);
    assert.equal(Object.hasOwn(result.payload, "user"), false);
    assert.equal(result.setCookie, "");
  } finally {
    process.env.GOOGLE_SIGNIN_CLIENT_ID = previousClientId;
  }
});

test("logout revokes the server session and clears the browser cookie", async () => {
  const details = createCredentials("logout");
  const signedIn = await register(details);
  const result = await jsonRequest("/api/auth/logout", { method: "POST", body: {}, cookie: signedIn.cookie });
  assert.equal(result.response.status, 200);
  assert.match(result.setCookie, /Max-Age=0/i);

  const replay = await jsonRequest("/api/auth/me", { cookie: signedIn.cookie });
  assert.equal(replay.response.status, 401);
});

test("profile updates persist and notifications remain private with durable read state", async () => {
  const owner = await register(createCredentials("profile-owner"));
  const other = await register(createCredentials("profile-other"));

  const update = await jsonRequest("/api/auth/me", {
    method: "PUT", cookie: owner.cookie, body: { name: "Updated Student Name" },
  });
  assert.equal(update.response.status, 200);
  assert.equal(update.payload.name, "Updated Student Name");
  const profile = await jsonRequest("/api/auth/me", { cookie: owner.cookie });
  assert.equal(profile.payload.name, "Updated Student Name");

  const ownerNotifications = await jsonRequest("/api/notifications", { cookie: owner.cookie });
  const otherNotifications = await jsonRequest("/api/notifications", { cookie: other.cookie });
  assert.equal(ownerNotifications.response.status, 200);
  assert.equal(ownerNotifications.payload.length, 1);
  assert.equal(otherNotifications.payload.length, 1);
  assert.notEqual(ownerNotifications.payload[0].id, otherNotifications.payload[0].id);

  const read = await jsonRequest(`/api/notifications/${ownerNotifications.payload[0].id}/read`, {
    method: "PUT", cookie: owner.cookie, body: {},
  });
  assert.equal(read.response.status, 200);
  assert.equal(read.payload.read, true);
  const refreshed = await jsonRequest("/api/notifications", { cookie: owner.cookie });
  assert.equal(refreshed.payload[0].read, true);
  const otherStillUnread = await jsonRequest("/api/notifications", { cookie: other.cookie });
  assert.equal(otherStillUnread.payload[0].read, false);

  const crossUserRead = await jsonRequest(`/api/notifications/${ownerNotifications.payload[0].id}/read`, {
    method: "PUT", cookie: other.cookie, body: {},
  });
  assert.equal(crossUserRead.response.status, 404);
});

test("users cannot read, update, or delete another account's tasks", async () => {
  const firstUser = await register(createCredentials("owner"));
  const secondUser = await register(createCredentials("visitor"));
  const task = await jsonRequest("/api/tasks", {
    method: "POST",
    cookie: firstUser.cookie,
    body: {
      title: "Private advising follow-up",
      description: "Only the owner should see this item.",
      due_date: new Date(Date.now() + 86400000).toISOString(),
      priority: "High",
      user_id: 1,
    },
  });
  assert.equal(task.response.status, 201);
  assert.equal(task.payload.user_id, firstUser.payload.user.id);
  assert.notEqual(task.payload.user_id, 1);

  const ownerTasks = await jsonRequest("/api/tasks", { cookie: firstUser.cookie });
  assert.ok(ownerTasks.payload.some((item) => item.id === task.payload.id));
  const otherTasks = await jsonRequest("/api/tasks", { cookie: secondUser.cookie });
  assert.ok(Array.isArray(otherTasks.payload));
  assert.equal(otherTasks.payload.some((item) => item.title === "Private advising follow-up"), false);

  const update = await jsonRequest(`/api/tasks/${task.payload.id}`, {
    method: "PUT",
    cookie: secondUser.cookie,
    body: { title: "Attempted change", completed: true },
  });
  assert.equal(update.response.status, 404);

  const remove = await jsonRequest(`/api/tasks/${task.payload.id}`, {
    method: "DELETE",
    cookie: secondUser.cookie,
  });
  assert.equal(remove.response.status, 404);
  assert.ok(listRecords("tasks", "due_date", "asc", firstUser.payload.user.id).some((item) => item.id === task.payload.id));
});

test("assignments and tasks support validated CRUD and persist across mock API reads", async () => {
  const account = await register(createCredentials("crud"));
  const ownerId = account.payload.user.id;
  const dueDate = new Date(Date.now() + 2 * 86400000).toISOString();

  const createdAssignment = await jsonRequest("/api/assignments", {
    method: "POST",
    cookie: account.cookie,
    body: { title: "First draft", category: "Biology", description: "Read chapter 4", due_date: dueDate, user_id: 999 },
  });
  assert.equal(createdAssignment.response.status, 201);
  assert.equal(createdAssignment.payload.user_id, ownerId);
  assert.equal(createdAssignment.payload.category, "Biology");
  assert.equal(createdAssignment.payload.completed, false);

  const assignmentRead = await jsonRequest("/api/assignments", { cookie: account.cookie });
  assert.ok(assignmentRead.payload.some((item) => item.id === createdAssignment.payload.id));
  const changedDueDate = new Date(Date.now() + 5 * 86400000).toISOString();
  const editedAssignment = await jsonRequest(`/api/assignments/${createdAssignment.payload.id}`, {
    method: "PUT",
    cookie: account.cookie,
    body: { title: "Final draft", category: "Cell Biology", description: "Include diagrams", due_date: changedDueDate, completed: true },
  });
  assert.equal(editedAssignment.response.status, 200);
  assert.equal(editedAssignment.payload.title, "Final draft");
  assert.equal(editedAssignment.payload.category, "Cell Biology");
  assert.equal(editedAssignment.payload.completed, true);
  const persistedAssignment = await jsonRequest("/api/assignments", { cookie: account.cookie });
  assert.ok(persistedAssignment.payload.some((item) => item.id === createdAssignment.payload.id && item.completed));

  const pendingAssignment = await jsonRequest(`/api/assignments/${createdAssignment.payload.id}`, {
    method: "PUT", cookie: account.cookie, body: { completed: false },
  });
  assert.equal(pendingAssignment.payload.completed, false);
  const removedAssignment = await jsonRequest(`/api/assignments/${createdAssignment.payload.id}`, {
    method: "DELETE", cookie: account.cookie,
  });
  assert.equal(removedAssignment.response.status, 200);
  assert.equal((await jsonRequest("/api/assignments", { cookie: account.cookie })).payload.some((item) => item.id === createdAssignment.payload.id), false);

  const createdTask = await jsonRequest("/api/tasks", {
    method: "POST",
    cookie: account.cookie,
    body: { title: "Study outline", category: "Exam prep", description: "Review notes", due_date: dueDate, priority: "High", user_id: 999 },
  });
  assert.equal(createdTask.response.status, 201);
  assert.equal(createdTask.payload.user_id, ownerId);
  const taskRead = await jsonRequest("/api/tasks", { cookie: account.cookie });
  assert.ok(taskRead.payload.some((item) => item.id === createdTask.payload.id));
  const editedTask = await jsonRequest(`/api/tasks/${createdTask.payload.id}`, {
    method: "PUT",
    cookie: account.cookie,
    body: { title: "Revised study outline", priority: "Medium", completed: true },
  });
  assert.equal(editedTask.response.status, 200);
  assert.equal(editedTask.payload.title, "Revised study outline");
  assert.equal(editedTask.payload.priority, "Medium");
  assert.equal(editedTask.payload.completed, true);
  assert.ok((await jsonRequest("/api/tasks", { cookie: account.cookie })).payload.some((item) => item.id === createdTask.payload.id && item.completed));

  const reopenedTask = await jsonRequest(`/api/tasks/${createdTask.payload.id}`, {
    method: "PUT", cookie: account.cookie, body: { completed: false },
  });
  assert.equal(reopenedTask.payload.completed, false);
  const deletedTask = await jsonRequest(`/api/tasks/${createdTask.payload.id}`, { method: "DELETE", cookie: account.cookie });
  assert.equal(deletedTask.response.status, 200);
  assert.equal((await jsonRequest("/api/tasks", { cookie: account.cookie })).payload.some((item) => item.id === createdTask.payload.id), false);

  const invalidAssignment = await jsonRequest("/api/assignments", {
    method: "POST", cookie: account.cookie, body: { title: "Missing date" },
  });
  assert.equal(invalidAssignment.response.status, 400);
  const invalidTask = await jsonRequest("/api/tasks", {
    method: "POST", cookie: account.cookie, body: { title: "Wrong priority", due_date: dueDate, priority: "Urgent" },
  });
  assert.equal(invalidTask.response.status, 400);
  const invalidPatch = await jsonRequest("/api/tasks/1", {
    method: "PUT", cookie: account.cookie, body: { completed: "yes" },
  });
  assert.equal(invalidPatch.response.status, 400);
});

test("assignments, opportunities, scholarships, integrations, and dashboards are account-specific", async () => {
  const owner = await register(createCredentials("private-owner"));
  const other = await register(createCredentials("private-other"));
  const ownerId = owner.payload.user.id;

  const privateAssignment = await jsonRequest("/api/assignments", {
    method: "POST",
    cookie: owner.cookie,
    body: { title: "Private assignment", due_date: new Date(Date.now() + 86400000).toISOString() },
  });
  const privateOpportunity = await jsonRequest("/api/opportunities", {
    method: "POST",
    cookie: owner.cookie,
    body: { title: "Private internship", deadline: new Date(Date.now() + 86400000).toISOString() },
  });
  const privateScholarship = await jsonRequest("/api/scholarships", {
    method: "POST",
    cookie: owner.cookie,
    body: { name: "Private award", deadline: new Date(Date.now() + 86400000).toISOString() },
  });
  const privateIntegration = await jsonRequest("/api/integrations/connect", {
    method: "POST",
    cookie: owner.cookie,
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
    method: "POST", cookie: owner.cookie, body: { platform: "Private test connector" },
  });
  assert.equal(unsupportedIntegration.response.status, 400);

  const otherAssignments = await jsonRequest("/api/assignments", { cookie: other.cookie });
  assert.equal(otherAssignments.response.status, 200);
  assert.equal(otherAssignments.payload.length, 0, "private assignments must not be visible to another account");
  const otherOpportunities = await jsonRequest("/api/opportunities", { cookie: other.cookie });
  assert.equal(otherOpportunities.response.status, 200);
  assert.equal(otherOpportunities.payload.some((item) => item.title === "Private internship"), false);
  assert.ok(otherOpportunities.payload.every((item) => !item.saved && item.application_status === null));
  const otherScholarships = await jsonRequest("/api/scholarships", { cookie: other.cookie });
  assert.equal(otherScholarships.response.status, 200);
  assert.equal(otherScholarships.payload.some((item) => item.name === "Private award"), false);
  assert.ok(otherScholarships.payload.every((item) => !item.saved && item.application_status === null));
  const attemptedAssignmentEdit = await jsonRequest(`/api/assignments/${privateAssignment.payload.id}`, {
    method: "PUT", cookie: other.cookie, body: { title: "Not yours" },
  });
  assert.equal(attemptedAssignmentEdit.response.status, 404);
  const attemptedAssignmentDelete = await jsonRequest(`/api/assignments/${privateAssignment.payload.id}`, {
    method: "DELETE", cookie: other.cookie,
  });
  assert.equal(attemptedAssignmentDelete.response.status, 404);
  const ownerStillHasAssignment = await jsonRequest("/api/assignments", { cookie: owner.cookie });
  assert.ok(ownerStillHasAssignment.payload.some((item) => item.id === privateAssignment.payload.id));

  const otherIntegrations = await jsonRequest("/api/integrations", { cookie: other.cookie });
  assert.deepEqual(otherIntegrations.payload.integrations, []);
  const otherDashboard = await jsonRequest("/api/dashboard", { cookie: other.cookie });
  assert.deepEqual(otherDashboard.payload.integrations, []);
  assert.deepEqual(otherDashboard.payload.summary.pendingDeadlines, []);
});

test("opportunity and scholarship tracking is user-specific, filterable, and persistent across mock reads", async () => {
  const owner = await register(createCredentials("catalog-owner"));
  const other = await register(createCredentials("catalog-other"));
  const opportunitiesBefore = await jsonRequest("/api/opportunities", { cookie: owner.cookie });
  const scholarshipsBefore = await jsonRequest("/api/scholarships", { cookie: owner.cookie });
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
    method: "PUT", cookie: owner.cookie, body: { saved: true },
  });
  assert.equal(savedOpportunity.response.status, 200);
  assert.equal(savedOpportunity.payload.saved, true);
  const opportunityApplied = await jsonRequest(`/api/opportunities/${internship.id}/tracking`, {
    method: "PUT", cookie: owner.cookie, body: { application_status: "Applied" },
  });
  assert.equal(opportunityApplied.payload.application_status, "Applied");

  const savedScholarship = await jsonRequest(`/api/scholarships/${scholarship.id}/tracking`, {
    method: "PUT", cookie: owner.cookie, body: { saved: true, application_status: "Shortlisted" },
  });
  assert.equal(savedScholarship.response.status, 200);
  assert.equal(savedScholarship.payload.saved, true);
  assert.equal(savedScholarship.payload.application_status, "Shortlisted");

  const ownerCatalogAfterRefresh = await jsonRequest("/api/opportunities", { cookie: owner.cookie });
  const persistedInternship = ownerCatalogAfterRefresh.payload.find((item) => item.id === internship.id);
  assert.equal(persistedInternship.saved, true);
  assert.equal(persistedInternship.application_status, "Applied");
  const persistedScholarship = (await jsonRequest("/api/scholarships", { cookie: owner.cookie })).payload.find((item) => item.id === scholarship.id);
  assert.equal(persistedScholarship.saved, true);
  assert.equal(persistedScholarship.application_status, "Shortlisted");

  const otherCatalog = await jsonRequest("/api/opportunities", { cookie: other.cookie });
  const otherInternship = otherCatalog.payload.find((item) => item.id === internship.id);
  assert.equal(otherInternship.saved, false);
  assert.equal(otherInternship.application_status, null);
  const otherScholarship = (await jsonRequest("/api/scholarships", { cookie: other.cookie })).payload.find((item) => item.id === scholarship.id);
  assert.equal(otherScholarship.saved, false);
  assert.equal(otherScholarship.application_status, null);

  const invalidStatus = await jsonRequest(`/api/opportunities/${internship.id}/tracking`, {
    method: "PUT", cookie: owner.cookie, body: { application_status: "Guaranteed" },
  });
  assert.equal(invalidStatus.response.status, 400);
  const unknownOpportunity = await jsonRequest("/api/opportunities/999999/tracking", {
    method: "PUT", cookie: owner.cookie, body: { saved: true },
  });
  assert.equal(unknownOpportunity.response.status, 404);

  const removedOpportunity = await jsonRequest(`/api/opportunities/${internship.id}/tracking`, {
    method: "PUT", cookie: owner.cookie, body: { saved: false },
  });
  assert.equal(removedOpportunity.response.status, 200);
  const removedScholarship = await jsonRequest(`/api/scholarships/${scholarship.id}/tracking`, {
    method: "PUT", cookie: owner.cookie, body: { saved: false },
  });
  assert.equal(removedScholarship.response.status, 200);
  assert.equal((await jsonRequest("/api/opportunities", { cookie: owner.cookie })).payload.find((item) => item.id === internship.id).saved, false);
  assert.equal((await jsonRequest("/api/scholarships", { cookie: owner.cookie })).payload.find((item) => item.id === scholarship.id).saved, false);

  const upcoming = ownerCatalogAfterRefresh.payload.filter((item) => item.saved && new Date(item.deadline).getTime() >= Date.now());
  assert.ok(upcoming.some((item) => item.id === internship.id));
  assert.equal(ownerCatalogAfterRefresh.payload.filter((item) => item.category === "Hackathon").length, 1);
});
