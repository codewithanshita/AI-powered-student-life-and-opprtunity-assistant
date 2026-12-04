import { useState } from "react";
import { studentApi } from "./studentApi";
import { SectionCard } from "./components";

interface AiChatSectionProps {
  onContextRefresh?: () => Promise<void>;
}

export default function AiChatSection({ onContextRefresh }: AiChatSectionProps) {
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function sendMessage() {
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setError("");
    setMessages((current) => [...current, { role: "user", content: text }]);
    setLoading(true);

    try {
      const response = await studentApi.chatAssistant(text);
      setMessages((current) => [...current, { role: "assistant", content: response.reply }]);
      if (onContextRefresh) void onContextRefresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The assistant could not respond. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <SectionCard title="AI student assistant" subtitle="Ask about your assignments, tasks, deadlines, or study planning.">
      <div className="ai-chat">
        {messages.length === 0 && (
          <div className="ai-chat-welcome">
            <span className="ai-spark" aria-hidden="true">✦</span>
            <p>I can help you plan around your upcoming assignments and tasks. What would you like to know?</p>
          </div>
        )}
        {error && <div className="manager-error ai-message" role="alert">{error}</div>}
        <div className="ai-chat-messages">
          {messages.map((msg, index) => (
            <div
              key={index}
              className={`ai-chat-message ${msg.role === "user" ? "ai-chat-user" : "ai-chat-assistant"}`}
            >
              {msg.role === "user" ? (
                <div className="ai-chat-bubble ai-chat-bubble-user">{msg.content}</div>
              ) : (
                <div className="ai-chat-bubble ai-chat-bubble-assistant">{msg.content}</div>
              )}
            </div>
          ))}
          {loading && (
            <div className="ai-chat-message ai-chat-assistant">
              <div className="ai-chat-bubble ai-chat-bubble-assistant"><span className="auth-spinner" /> Thinking…</div>
            </div>
          )}
        </div>
        <div className="ai-chat-input">
          <input
            type="text"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") void sendMessage(); }}
            placeholder="Ask about your assignments, tasks, or deadlines…"
            disabled={loading}
            maxLength={4000}
          />
          <button className="manager-save-button" type="button" disabled={loading || !input.trim()} onClick={() => void sendMessage()}>
            {loading ? "Sending…" : "Send"}
          </button>
        </div>
      </div>
    </SectionCard>
  );
}