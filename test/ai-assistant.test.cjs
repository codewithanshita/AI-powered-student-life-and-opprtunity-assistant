const test = require("node:test");
const assert = require("node:assert/strict");
const {
  AiProviderNotConfiguredError,
  AiRateLimitExhaustedError,
  InvalidAiResponseError,
  analyzeAssignment,
  MAX_AI_ATTEMPTS,
  parseProviderResponse,
  validateAssignmentAnalysis,
  validateAssignmentInstructions,
} = require("../dist/ai/assignmentAnalysis.js");
const {
  AiChatNotConfiguredError,
  AiChatRateLimitExhaustedError,
  chatAssistant,
  MAX_CHAT_ATTEMPTS,
} = require("../dist/ai/aiChat.js");

const instructionText = "Write a short biology lab report comparing the two plant growth groups. Include methods, results, and one chart.";

function modelDraft(overrides = {}) {
  return {
    title: "Plant growth lab report",
    subject: "Biology",
    description: "Compare the two plant growth groups and include methods, results, and a chart.",
    dueDate: null,
    deadlineNeedsConfirmation: true,
    deadlineQuestion: "What is the due date for this lab report?",
    deadlineEvidence: null,
    priority: "Medium",
    subtasks: [
      { title: "Review the plant growth data", description: "Check the measurements for both groups." },
      { title: "Draft the methods and results", description: "Summarize the experiment and compare outcomes." },
    ],
    ...overrides,
  };
}

test("assignment analysis input is validated and bounded", () => {
  assert.equal(validateAssignmentInstructions(null).valid, false);
  assert.equal(validateAssignmentInstructions("too short").valid, false);
  assert.equal(validateAssignmentInstructions("x".repeat(10_001)).valid, false);
  const valid = validateAssignmentInstructions(`  ${instructionText}  `);
  assert.equal(valid.valid, true);
  assert.equal(valid.text, instructionText);
});

test("missing or unclear deadlines are null and ask the student to confirm", () => {
  const missing = validateAssignmentAnalysis(modelDraft(), instructionText);
  assert.equal(missing.dueDate, null);
  assert.equal(missing.deadlineNeedsConfirmation, true);
  assert.ok(missing.deadlineQuestion);

  const unclearText = `${instructionText} Please submit sometime next week.`;
  const unclear = validateAssignmentAnalysis(modelDraft({
    dueDate: "2026-12-10",
    deadlineNeedsConfirmation: false,
    deadlineQuestion: null,
    deadlineEvidence: "sometime next week",
  }), unclearText);
  assert.equal(unclear.dueDate, null);
  assert.equal(unclear.deadlineNeedsConfirmation, true);
  assert.ok(unclear.deadlineQuestion);
});

test("only a quoted full-year calendar date matching the instructions is accepted", () => {
  const text = "Submit the chemistry worksheet by 2026-12-10. Include your calculations.";
  const output = validateAssignmentAnalysis(modelDraft({
    dueDate: "2026-12-10",
    deadlineNeedsConfirmation: false,
    deadlineQuestion: null,
    deadlineEvidence: "2026-12-10",
  }), text);
  assert.equal(output.dueDate, "2026-12-10");
  assert.equal(output.deadlineNeedsConfirmation, false);

  const fabricated = validateAssignmentAnalysis(modelDraft({
    dueDate: "2026-12-11",
    deadlineNeedsConfirmation: false,
    deadlineQuestion: null,
    deadlineEvidence: "2026-12-10",
  }), text);
  assert.equal(fabricated.dueDate, null);
  assert.equal(fabricated.deadlineNeedsConfirmation, true);
});

test("malformed model envelopes, JSON, and structured fields are rejected", () => {
  assert.throws(() => parseProviderResponse({ choices: [] }), InvalidAiResponseError);
  assert.throws(() => parseProviderResponse({ choices: [{ message: { content: "not-json" } }] }), InvalidAiResponseError);
  assert.throws(() => validateAssignmentAnalysis(modelDraft({ priority: "Urgent" }), instructionText), InvalidAiResponseError);
  assert.throws(() => validateAssignmentAnalysis(modelDraft({ subtasks: [] }), instructionText), InvalidAiResponseError);
  assert.throws(() => validateAssignmentAnalysis(modelDraft({ dueDate: "2026-02-31" }), instructionText), InvalidAiResponseError);
});

test("replaceable provider adapter receives only assignment text and returns validated draft", async () => {
  let received;
  const provider = {
    async analyze(text, currentDate) {
      received = { text, currentDate };
      return modelDraft();
    },
  };
  const result = await analyzeAssignment(instructionText, provider);
  assert.equal(received.text, instructionText);
  assert.match(received.currentDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(result.title, "Plant growth lab report");
  assert.equal(result.subtasks.length, 2);
});

test("missing credentials produce an explicit provider configuration error", async () => {
  const keys = ["AI_API_KEY", "AI_MODEL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    await assert.rejects(() => analyzeAssignment(instructionText), AiProviderNotConfiguredError);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("placeholder credentials are reported as missing configuration without calling the provider", async () => {
  const keys = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  let fetchCalls = 0;
  try {
    process.env.AI_API_KEY = "your_openai_api_key_here";
    process.env.AI_MODEL = "gpt-4o-mini";
    process.env.AI_BASE_URL = "https://api.openai.com/v1";
    global.fetch = async (...args) => {
      fetchCalls += 1;
      return originalFetch(...args);
    };
    await assert.rejects(() => analyzeAssignment(instructionText), AiProviderNotConfiguredError);
    assert.equal(fetchCalls, 0, "a placeholder key must never trigger a provider request");
  } finally {
    global.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("rate-limited provider response is retried and succeeds on a later attempt", async () => {
  const keys = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const calls = [];
  try {
    process.env.AI_API_KEY = "test-only-key";
    process.env.AI_MODEL = "test-only-model";
    process.env.AI_BASE_URL = "http://localhost/test-provider/v1";
    global.fetch = async (input) => {
      calls.push(input);
      if (calls.length === 1) {
        return new Response(JSON.stringify({ error: { message: "rate limited" } }), {
          status: 429,
          headers: { "Content-Type": "application/json", "retry-after": "0" },
        });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(modelDraft()) } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    const result = await analyzeAssignment(instructionText);
    assert.equal(result.title, "Plant growth lab report");
    assert.equal(calls.length, 2, "expected one retry after a 429");
  } finally {
    global.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("exhausted rate-limit retries throw a clear error without continuous retrying", async () => {
  const keys = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const calls = [];
  try {
    process.env.AI_API_KEY = "test-only-key";
    process.env.AI_MODEL = "test-only-model";
    process.env.AI_BASE_URL = "http://localhost/test-provider/v1";
    global.fetch = async () => {
      calls.push(arguments);
      return new Response(JSON.stringify({ error: { message: "rate limited" } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "retry-after": "0" },
      });
    };
    await assert.rejects(() => analyzeAssignment(instructionText), AiRateLimitExhaustedError);
    assert.equal(calls.length, MAX_AI_ATTEMPTS, "must stop retrying after the configured attempt cap");
  } finally {
    global.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

const chatContext = {
  upcomingAssignments: [
    { id: 1, title: "Biology lab report", due_date: "2026-12-10T00:00:00.000Z", category: "Science", completed: false },
  ],
  upcomingTasks: [
    { id: 2, title: "Review lecture notes", due_date: "2026-12-05T00:00:00.000Z", priority: "High", category: "Study", completed: false },
  ],
};

test("chat assistant returns a reply from the provider", async () => {
  const keys = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  try {
    process.env.AI_API_KEY = "test-only-key";
    process.env.AI_MODEL = "test-only-model";
    process.env.AI_BASE_URL = "http://localhost/test-provider/v1";
    global.fetch = async () => {
      return new Response(JSON.stringify({ choices: [{ message: { content: "Focus on the biology lab report first since it is due sooner." } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    const reply = await chatAssistant("What should I work on first?", chatContext);
    assert.ok(reply.includes("biology lab report"));
  } finally {
    global.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("chat assistant rate-limited response is retried and succeeds", async () => {
  const keys = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const calls = [];
  try {
    process.env.AI_API_KEY = "test-only-key";
    process.env.AI_MODEL = "test-only-model";
    process.env.AI_BASE_URL = "http://localhost/test-provider/v1";
    global.fetch = async () => {
      calls.push(1);
      if (calls.length === 1) {
        return new Response(JSON.stringify({ error: { message: "rate limited" } }), {
          status: 429,
          headers: { "Content-Type": "application/json", "retry-after": "0" },
        });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: "Try the high-priority task first." } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    const reply = await chatAssistant("Help me plan.", chatContext);
    assert.ok(reply.includes("high-priority task"));
    assert.equal(calls.length, 2, "expected one retry after a 429");
  } finally {
    global.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("chat assistant stops retrying after the attempt cap", async () => {
  const keys = ["AI_API_KEY", "AI_MODEL", "AI_BASE_URL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const calls = [];
  try {
    process.env.AI_API_KEY = "test-only-key";
    process.env.AI_MODEL = "test-only-model";
    process.env.AI_BASE_URL = "http://localhost/test-provider/v1";
    global.fetch = async () => {
      calls.push(1);
      return new Response(JSON.stringify({ error: { message: "rate limited" } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "retry-after": "0" },
      });
    };
    await assert.rejects(() => chatAssistant("Help me plan.", chatContext), AiChatRateLimitExhaustedError);
    assert.equal(calls.length, MAX_CHAT_ATTEMPTS, "must stop retrying after the configured attempt cap");
  } finally {
    global.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("chat assistant missing credentials throws not configured error without calling provider", async () => {
  const keys = ["AI_API_KEY", "AI_MODEL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalFetch = global.fetch;
  let fetchCalls = 0;
  try {
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
    global.fetch = async () => {
      fetchCalls += 1;
      return originalFetch(...arguments);
    };
    await assert.rejects(() => chatAssistant("Hello", chatContext), AiChatNotConfiguredError);
    assert.equal(fetchCalls, 0, "missing credentials must never trigger a provider request");
  } finally {
    global.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
