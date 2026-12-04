const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.USE_MOCK_DATA = "true";
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
process.env.GOOGLE_REDIRECT_URI = "http://127.0.0.1:3000/api/integrations/gmail/callback";
process.env.FRONTEND_URL = "http://127.0.0.1:5173";

const gmailOAuthService = require("../dist/services/gmailOAuthService");
const { generateOAuthState, validateOAuthState, generateGoogleAuthorizationUrl, exchangeAuthorizationCode } = gmailOAuthService;

test.before(() => {
  global.__OAuthStateStore__ = {};
});

test.after(() => {
  delete global.__OAuthStateStore__;
});

test("generateOAuthState creates a UUID and stores it with user ID", async () => {
  const userId = "user-123";
  const state = generateOAuthState(userId);
  // UUID format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx (version 4)
  assert.ok(typeof state === "string" && state.includes("-"), "State should be a string with hyphens");
  assert.notEqual(state.indexOf("-"), -1, "State should contain hyphens");
  assert.ok(/^[0-9a-f-]+$/.test(state), "State should only contain hex digits and hyphens");
  const validated = validateOAuthState(state);
  assert.notEqual(validated, null, "State should be valid immediately after generation");
  if (validated) {
    assert.strictEqual(validated.userId, userId, "Validated user ID should match");
  }
});

test("validateOAuthState returns correct user ID", async () => {
  const userId = "user-456";
  const state = generateOAuthState(userId);
  const result = validateOAuthState(state);
  assert.notEqual(result, null, "Should return valid result");
  assert.notEqual(result, undefined, "Should not return undefined");
  if (result) {
    assert.strictEqual(result.userId, userId, "User ID should match");
  }
});

test("state cannot be reused after validation", async () => {
  const userId = "user-789";
  const state = generateOAuthState(userId);
  const firstResult = validateOAuthState(state);
  assert.notEqual(firstResult, null, "First validation should succeed");
  const secondResult = validateOAuthState(state);
  assert.equal(secondResult, null, "State should not be reusable after validation");
});

test("expired state is rejected", async () => {
  const userId = "user-expired";
  const state = generateOAuthState(userId);
  // Use the module's stateStore to set expiration (11 minutes ago)
  const entry = gmailOAuthService.stateStore[state];
  if (entry) {
    entry.timestamp = Date.now() - 11 * 60 * 1000;
  }
  const result = validateOAuthState(state);
  assert.equal(result, null, "Expired state should be rejected");
});

test("generateGoogleAuthorizationUrl contains Gmail read-only scope", () => {
  const state = "test-state-123";
  const authUrl = generateGoogleAuthorizationUrl(state);
  // The URL should include Gmail readonly scope - check for the scope parameter
  assert.ok(authUrl.includes("gmail.readonly"), "URL should include Gmail readonly scope");
  assert.ok(authUrl.includes("state=test-state-123"), "URL should include the state parameter");
  assert.ok(authUrl.includes("response_type=code"), "URL should include response_type=code");
  assert.ok(authUrl.includes("access_type=offline"), "URL should include access_type=offline");
});

test("exchangeAuthorizationCode success with mocked fetch", async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    assert.ok(url.includes("https://oauth2.googleapis.com/token"), "Should call Google token endpoint");
    return new Response(JSON.stringify({
      access_token: "mock-access-token",
      refresh_token: "mock-refresh-token",
      expires_in: 3600,
      scope: "https://www.googleapis.com/auth/gmail.readonly",
      token_type: "Bearer"
    }), { status: 200 });
  };

  try {
    const result = await exchangeAuthorizationCode("mock-auth-code");
    assert.notEqual(result, null, "Should return token data");
    assert.strictEqual(result.access_token, "mock-access-token", "Access token should match");
    assert.strictEqual(result.refresh_token, "mock-refresh-token", "Refresh token should match");
  } finally {
    global.fetch = originalFetch;
  }
});

test("exchangeAuthorizationCode throws on missing configuration", async () => {
  const originalClientId = process.env.GOOGLE_CLIENT_ID;
  const originalClientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const originalRedirectUri = process.env.GOOGLE_REDIRECT_URI;

  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_REDIRECT_URI;

  try {
    let threw = false;
    try {
      await exchangeAuthorizationCode("some-code");
    } catch (error) {
      threw = true;
      assert.ok(error.message.includes("not configured"), "Should throw error about missing configuration");
    }
    assert.ok(threw, "Should have thrown an error");
  } finally {
    if (originalClientId !== undefined) process.env.GOOGLE_CLIENT_ID = originalClientId;
    if (originalClientSecret !== undefined) process.env.GOOGLE_CLIENT_SECRET = originalClientSecret;
    if (originalRedirectUri !== undefined) process.env.GOOGLE_REDIRECT_URI = originalRedirectUri;
  }
});

test("validateOAuthState returns null for invalid state", async () => {
  const result = validateOAuthState("non-existent-state");
  assert.equal(result, null, "Invalid state should return null");
});

test("token store is per-user isolated", async () => {
  const state1 = generateOAuthState("user-a");
  const state2 = generateOAuthState("user-b");
  const result1 = validateOAuthState(state1);
  const result2 = validateOAuthState(state2);
  assert.notEqual(result1, null, "User A state should be valid");
  assert.notEqual(result2, null, "User B state should be valid");
  if (result1 && result2) {
    assert.strictEqual(result1.userId, "user-a", "User A should get their own user ID");
    assert.strictEqual(result2.userId, "user-b", "User B should get their own user ID");
  }
});