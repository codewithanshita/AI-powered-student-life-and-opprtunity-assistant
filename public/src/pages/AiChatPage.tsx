import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { sendChatMessage } from "../api";
import { useNavigate, Navigate } from "react-router-dom";

function AiChatPage() {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) return <Navigate to="/login" />;

  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async () => {
    if (!input.trim()) return;
    setMessages(prev => [...prev, { role: "user", content: input }]);
    setInput("");
    setLoading(true);
    setError(null);
    try {
      const res = await sendChatMessage(input);
      const data = res.success && res.data ? res.data : null;
      if (data && data.reply) {
        setMessages(prev => [...prev, { role: "assistant", content: data.reply }]);
      }
    } catch (e) {
      setError("Failed to get AI response. Please try again.");
      setMessages(prev => [...prev, { role: "assistant", content: "Sorry, I encountered an error. Please try again." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">AI Assistant</h1>
      {error && <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-3 mb-4 rounded-md">{error}</div>}
      <div className="h-96 bg-white rounded-lg p-6 mb-6 overflow-y-auto min-h-[200px]">
        {messages.map((msg, i) => (
          <div key={i} className={msg.role === "user" ? "bg-primary/10 text-primary mb-3 rounded-lg p-3 flex items-end" : "bg-gray-100 mb-3 rounded-lg p-3"}>
            <div className={msg.role === "user" ? "max-w-xs" : "max-w-lg"}>
              <p className={msg.role === "user" ? "text-primary" : "text-gray-800"}>
                {msg.content}
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className="bg-white rounded-lg p-4 shadow-sm">
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
            placeholder="Type a message..."
            className="flex-1 px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <button onClick={sendMessage} disabled={loading} className="px-4 py-2 bg-primary text-white rounded-md hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed">
            {loading ? "Sending..." : "Send"}
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}

export default AiChatPage;