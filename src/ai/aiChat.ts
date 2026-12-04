export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export interface ChatContext {
  upcomingAssignments: Array<{ id: number; title: string; due_date: string; category?: string | null; completed: boolean }>;
  upcomingTasks: Array<{ id: number; title: string; due_date: string; priority?: string | null; category?: string | null; completed: boolean }>;
}

export class AiChatNotConfiguredError extends Error {
  constructor() {
    super("AI assistant is not configured. Add AI_API_KEY and AI_MODEL to the backend environment, then restart the server.");
    this.name = "AiChatNotConfiguredError";
  }
}

export class AiChatUnavailableError extends Error {
  constructor() {
    super("The AI assistant could not complete your request. Please try again later.");
    this.name = "AiChatUnavailableError";
  }
}

export class AiChatRateLimitExhaustedError extends Error {
  readonly retryAfterSeconds: number | null;
  constructor(retryAfterSeconds: number | null) {
    const hint =
      retryAfterSeconds != null && retryAfterSeconds > 0
        ? ` Please try again in ${Math.ceil(retryAfterSeconds)} second${retryAfterSeconds > 1 ? "s" : ""}.`
        : " Please try again later.";
    super(`The AI assistant is rate-limited (quota exhausted).${hint}`);
    this.name = "AiChatRateLimitExhaustedError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class AiChatInvalidResponseError extends Error {
  constructor() {
    super("The AI assistant returned an unusable response. Please try again or rephrase your question.");
    this.name = "AiChatInvalidResponseError";
  }
}

const PLACEHOLDER_CREDENTIALS = new Set([
  "your_openai_api_key_here",
  "your_api_key_here",
  "your_jwt_secret_key_here",
  "sk-your-key-here",
  "replace-me",
  "changeme",
]);

function isPlaceholderCredential(value: string | undefined): value is string {
  if (!value) return false;
  return !PLACEHOLDER_CREDENTIALS.has(value.trim().toLowerCase());
}

const MAX_MESSAGE_LENGTH = 4_000;

const MAX_CHAT_ATTEMPTS = 4;
const BASE_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds;
  const date = new Date(value);
  if (Number.isFinite(date.getTime())) {
    const diff = (date.getTime() - Date.now()) / 1000;
    return diff > 0 ? diff : 0;
  }
  return null;
}

function formatContext(context: ChatContext): string {
  const parts: string[] = [];
  if (context.upcomingAssignments.length > 0) {
    parts.push("Upcoming assignments:");
    for (const a of context.upcomingAssignments.slice(0, 10)) {
      parts.push(`- ${a.title} (due ${a.due_date}, ${a.completed ? "completed" : "pending"}${a.category ? ", category: " + a.category : ""})`);
    }
  }
  if (context.upcomingTasks.length > 0) {
    parts.push("Pending tasks:");
    for (const t of context.upcomingTasks.slice(0, 10)) {
      parts.push(`- ${t.title} (due ${t.due_date}, priority: ${t.priority ?? "Medium"}, ${t.completed ? "completed" : "pending"}${t.category ? ", category: " + t.category : ""})`);
    }
  }
  return parts.join("\n");
}

function configuredChatProvider(): {
  apiKey: string;
  model: string;
  endpoint: URL;
} {
  const apiKey = process.env.AI_API_KEY?.trim();
  const model = process.env.AI_MODEL?.trim();
  const baseUrl = process.env.AI_BASE_URL?.trim() || "https://api.openai.com/v1";

  if (!isPlaceholderCredential(apiKey) || !isPlaceholderCredential(model)) {
    throw new AiChatNotConfiguredError();
  }

  let endpoint: URL;
  try {
    const base = new URL(baseUrl);
    if (base.protocol !== "https:" && base.hostname !== "localhost" && base.hostname !== "127.0.0.1") {
      throw new Error("AI endpoint must use HTTPS.");
    }
    if (base.username || base.password) throw new Error("AI endpoint URL must not contain credentials.");
    endpoint = new URL("chat/completions", `${base.toString().replace(/\/+$/, "")}/`);
  } catch {
    throw new AiChatNotConfiguredError();
  }

  return { apiKey, model, endpoint };
}

async function fetchChatCompletion(
  provider: { apiKey: string; model: string; endpoint: URL },
  messages: Array<{ role: string; content: string }>,
): Promise<string> {
  let lastRateLimit: number | null = null;
  for (let attempt = 0; attempt < MAX_CHAT_ATTEMPTS; attempt++) {
    let response: Response;
    try {
      response = await fetch(provider.endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(25_000),
        headers: {
          Authorization: `Bearer ${provider.apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          model: provider.model,
          temperature: 0.4,
          max_tokens: 1000,
          messages,
        }),
      });
    } catch {
      throw new AiChatUnavailableError();
    }

    if (response.status === 429) {
      lastRateLimit = parseRetryAfter(response.headers.get("retry-after"));
      if (attempt < MAX_CHAT_ATTEMPTS - 1) {
        const delayMs = lastRateLimit != null
          ? Math.min(lastRateLimit * 1000, MAX_BACKOFF_MS)
          : Math.min(BASE_BACKOFF_MS * 2 ** attempt, MAX_BACKOFF_MS);
        await sleep(delayMs);
        continue;
      }
      throw new AiChatRateLimitExhaustedError(lastRateLimit);
    }

    if (!response.ok) throw new AiChatUnavailableError();

    try {
      const payload = await response.json();
      if (!payload || !Array.isArray(payload.choices) || payload.choices.length === 0) {
        throw new AiChatInvalidResponseError();
      }
      const first = payload.choices[0];
      if (!first || !first.message || typeof first.message.content !== "string") {
        throw new AiChatInvalidResponseError();
      }
      return first.message.content.trim();
    } catch (error) {
      if (error instanceof AiChatInvalidResponseError || error instanceof AiChatRateLimitExhaustedError) throw error;
      throw new AiChatInvalidResponseError();
    }
  }
  throw new AiChatRateLimitExhaustedError(lastRateLimit);
}

function buildSystemPrompt(context: ChatContext): string {
  const contextText = formatContext(context);
  return [
    "You are a helpful AI student assistant for Orbit, a student productivity platform.",
    "Answer the student's question about their assignments, tasks, deadlines, or study planning.",
    "Be concise, encouraging, and practical. Focus on actionable next steps.",
    "Never invent deadlines, grades, or personal information. If you don't know something, say so.",
    "Do not offer to create, modify, or delete assignments or tasks directly; suggest the student do it themselves in the app.",
    "If the student asks about something outside student life (assignments, studying, opportunities, time management), politely steer back to student productivity.",
    "",
    "Current student context:",
    contextText || "(No upcoming assignments or tasks found.)",
    "",
    "Respond in plain text, not JSON. Keep answers under 300 words when possible.",
  ].join(" ");
}

export async function chatAssistant(
  message: string,
  context: ChatContext,
  provider: { apiKey: string; model: string; endpoint: URL } = configuredChatProvider(),
): Promise<string> {
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new AiChatInvalidResponseError();
  }

  const systemPrompt = buildSystemPrompt(context);
  const reply = await fetchChatCompletion(provider, [
    { role: "system", content: systemPrompt },
    { role: "user", content: trimmed },
  ]);

  if (!reply) throw new AiChatInvalidResponseError();
  return reply;
}

export { MAX_CHAT_ATTEMPTS };