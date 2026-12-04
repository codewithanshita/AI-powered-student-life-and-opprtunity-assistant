import { useState } from "react";
import { studentApi } from "./studentApi";
import type { AssignmentAnalysis, TaskInput } from "./types";
import { DateLabel, SectionCard } from "./components";

interface EditableSuggestion {
  id: number;
  title: string;
  description: string;
  dueDate: string;
  priority: "High" | "Medium" | "Low";
  selected: boolean;
}

interface AiAssistantSectionProps {
  onTasksSaved: () => Promise<void>;
}

function localDate(value: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : "";
}

function toLocalDateTime(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function AiAssistantSection({ onTasksSaved }: AiAssistantSectionProps) {
  const [instructions, setInstructions] = useState("");
  const [analysis, setAnalysis] = useState<AssignmentAnalysis | null>(null);
  const [suggestions, setSuggestions] = useState<EditableSuggestion[]>([]);
  const [confirmedDeadline, setConfirmedDeadline] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function analyze() {
    setError("");
    setNotice("");
    setAnalysis(null);
    setSuggestions([]);
    setConfirmedDeadline(false);
    setLoading(true);
    try {
      const response = await studentApi.analyzeAssignment(instructions);
      setAnalysis(response.analysis);
      setSuggestions(response.analysis.subtasks.map((task, index) => ({
        id: index + 1,
        title: task.title,
        description: task.description,
        dueDate: "",
        priority: response.analysis.priority,
        selected: true,
      })));
      if (response.analysis.deadlineNeedsConfirmation) {
        setNotice(response.analysis.deadlineQuestion || "Please confirm the assignment due date.");
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Analysis failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function updateSuggestion(id: number, patch: Partial<EditableSuggestion>) {
    setSuggestions((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function addSuggestion() {
    setSuggestions((current) => [...current, {
      id: Date.now(), title: "", description: "", dueDate: "", priority: analysis?.priority || "Medium", selected: true,
    }]);
  }

  async function saveSelectedTasks() {
    if (!analysis) return;
    const selected = suggestions.filter((item) => item.selected);
    if (!selected.length) {
      setError("Select at least one task to add.");
      return;
    }
    if (selected.some((item) => !item.title.trim() || !item.dueDate)) {
      setError("Give every selected task a title and due date before saving. AI does not assign task deadlines.");
      return;
    }
    if (analysis.deadlineNeedsConfirmation && (!confirmedDeadline || !analysis.dueDate)) {
      setError("Confirm or enter the assignment deadline before adding its suggested tasks.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    const savedIds: number[] = [];
    let lastFailure = "";
    for (const suggestion of selected) {
      try {
        const task: TaskInput = {
          title: suggestion.title.trim(),
          description: suggestion.description.trim() || null,
          due_date: new Date(suggestion.dueDate).toISOString(),
          priority: suggestion.priority,
          category: analysis.subject || "Assignment",
          completed: false,
        };
        await studentApi.createTask(task);
        savedIds.push(suggestion.id);
      } catch (requestError) {
        lastFailure = requestError instanceof Error ? requestError.message : "A task could not be saved.";
        break;
      }
    }

    if (savedIds.length > 0) {
      setSuggestions((current) => current.filter((item) => !savedIds.includes(item.id)));
      await onTasksSaved();
      setNotice(`${savedIds.length} task${savedIds.length === 1 ? "" : "s"} added to your task list. You can still review the remaining suggestions.`);
    }
    if (lastFailure) setError(`${lastFailure}${savedIds.length ? ` ${savedIds.length} earlier task${savedIds.length === 1 ? " was" : "s were"} saved successfully.` : ""}`);
    setSaving(false);
  }

  const selectedCount = suggestions.filter((item) => item.selected).length;
  const canSave = selectedCount > 0
    && suggestions.filter((item) => item.selected).every((item) => item.title.trim() && item.dueDate)
    && (!analysis?.deadlineNeedsConfirmation || (confirmedDeadline && Boolean(analysis.dueDate)));

  return (
    <SectionCard title="AI assignment assistant" subtitle="Turn assignment instructions into a reviewable plan. Nothing is saved until you confirm." >
      <div className="ai-assistant">
        <div className="ai-intro"><span className="ai-spark" aria-hidden="true">✦</span><p>Paste your assignment instructions. The assistant will draft a summary and smaller tasks for you to review.</p></div>
        <label className="ai-instructions-field"><span>Assignment instructions <small>{instructions.length}/10,000</small></span><textarea rows={7} maxLength={10000} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Paste the assignment prompt, requirements, and any due-date wording here…" /></label>
        <div className="ai-actions"><span className="ai-privacy-note">Only assignment text is sent to the configured AI provider. Do not include passwords or private account details.</span><button className="manager-save-button" type="button" disabled={loading || instructions.trim().length < 20} onClick={() => void analyze()}>{loading ? <><span className="auth-spinner" /> Analyzing…</> : "Analyze instructions"}</button></div>
        {!analysis && !error && !loading && <div className="ai-provider-hint">An AI provider must be configured on the backend. No demo results are generated.</div>}
        {error && <div className="manager-error ai-message" role="alert">{error}</div>}
        {notice && <div className="manager-feedback ai-message" role="status">{notice}</div>}

        {analysis && (
          <div className="ai-results">
            <div className="ai-results-heading"><div><span className="form-eyebrow">REVIEW THE DRAFT</span><h3>Assignment breakdown</h3></div><span className={`priority-pill ${analysis.priority.toLowerCase()}`}>{analysis.priority} priority</span></div>
            <div className="ai-summary-grid">
              <div className="ai-summary-item"><span>Title</span><strong>{analysis.title}</strong></div>
              <div className="ai-summary-item"><span>Subject</span><strong>{analysis.subject || "Not identified"}</strong></div>
              <div className="ai-summary-item ai-summary-wide"><span>Description</span><p>{analysis.description}</p></div>
              <div className="ai-summary-item"><span>Due date found</span><strong>{analysis.dueDate ? <DateLabel value={analysis.dueDate} prefix="" /> : "No clear date found"}</strong></div>
            </div>

            {analysis.deadlineNeedsConfirmation && (
              <div className="deadline-confirm-box">
                <strong>Confirm the deadline</strong>
                <p>{analysis.deadlineQuestion || "The instructions do not include a clear full date. Please confirm it."}</p>
                {analysis.deadlineEvidence && <small>Wording found: “{analysis.deadlineEvidence}”</small>}
                <label className="manager-field"><span>Assignment due date</span><input type="date" value={analysis.dueDate || ""} onChange={(event) => { setAnalysis({ ...analysis, dueDate: event.target.value || null }); setConfirmedDeadline(false); }} /></label>
                <label className="manager-complete-field"><input type="checkbox" checked={confirmedDeadline} onChange={(event) => setConfirmedDeadline(event.target.checked)} /><span>I confirm this assignment deadline is correct.</span></label>
              </div>
            )}
            {analysis.dueDate && !analysis.deadlineNeedsConfirmation && <div className="deadline-found"><span>✓</span> Date wording matched: “{analysis.deadlineEvidence}”. Please review it before saving tasks.</div>}

            <div className="suggestions-heading"><div><h3>Suggested smaller tasks</h3><p>Edit the suggestions and set dates yourself. The AI does not invent task deadlines.</p></div><button className="manager-cancel-button add-suggestion-button" type="button" onClick={addSuggestion}>＋ Add a task</button></div>
            <div className="suggestion-list">
              {suggestions.map((item, index) => (
                <article className={`suggestion-card${item.selected ? " selected" : ""}`} key={item.id}>
                  <label className="suggestion-select"><input type="checkbox" checked={item.selected} onChange={(event) => updateSuggestion(item.id, { selected: event.target.checked })} aria-label={`Include task ${index + 1}`} /></label>
                  <div className="suggestion-fields">
                    <label className="manager-field"><span>Task {index + 1} title</span><input maxLength={200} value={item.title} onChange={(event) => updateSuggestion(item.id, { title: event.target.value })} /></label>
                    <label className="manager-field"><span>Details <small>Optional</small></span><input maxLength={1000} value={item.description} onChange={(event) => updateSuggestion(item.id, { description: event.target.value })} /></label>
                    <div className="suggestion-meta-fields"><label className="manager-field"><span>Choose task due date</span><input type="datetime-local" value={item.dueDate} onChange={(event) => updateSuggestion(item.id, { dueDate: event.target.value })} /></label><label className="manager-field"><span>Priority</span><select value={item.priority} onChange={(event) => updateSuggestion(item.id, { priority: event.target.value as EditableSuggestion["priority"] })}><option>High</option><option>Medium</option><option>Low</option></select></label></div>
                  </div>
                  <button className="suggestion-remove" type="button" aria-label={`Remove task suggestion ${index + 1}`} onClick={() => setSuggestions((current) => current.filter((suggestion) => suggestion.id !== item.id))}>×</button>
                </article>
              ))}
            </div>
            <div className="ai-save-row"><span>{selectedCount} selected · not saved yet</span><button className="manager-save-button" type="button" disabled={saving || !canSave} onClick={() => void saveSelectedTasks()}>{saving ? "Saving tasks…" : `Add ${selectedCount || "selected"} task${selectedCount === 1 ? "" : "s"} to my list`}</button></div>
            {selectedCount > 0 && suggestions.some((item) => item.selected && !item.dueDate) && <p className="ai-form-hint">Choose a due date for each selected task to enable saving.</p>}
          </div>
        )}
      </div>
    </SectionCard>
  );
}
