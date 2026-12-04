import { useMemo, useState, type FormEvent } from "react";
import { studentApi } from "./studentApi";
import type { Assignment, AssignmentInput, StudentTask, TaskInput } from "./types";
import { DateLabel, EmptyState, LoadingRows, PriorityPill, SectionCard, SectionError } from "./components";

type ManagerItem = Assignment | StudentTask;
type Filter = "all" | "upcoming" | "overdue" | "pending" | "completed";

interface ManagementSectionProps {
  kind: "assignments" | "tasks";
  items: ManagerItem[];
  loading: boolean;
  error?: string;
  onChanged: () => Promise<void>;
}

interface FormValues {
  title: string;
  category: string;
  description: string;
  dueDate: string;
  priority: string;
  completed: boolean;
}

const emptyValues: FormValues = {
  title: "",
  category: "",
  description: "",
  dueDate: "",
  priority: "Medium",
  completed: false,
};

function localDateTime(value?: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isTask(item: ManagerItem): item is StudentTask {
  return "priority" in item;
}

export default function ManagementSection({ kind, items, loading, error, onChanged }: ManagementSectionProps) {
  const isAssignment = kind === "assignments";
  const [filter, setFilter] = useState<Filter>(isAssignment ? "upcoming" : "pending");
  const [formMode, setFormMode] = useState<"create" | ManagerItem | null>(null);
  const [form, setForm] = useState<FormValues>(emptyValues);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState<number | null>(null);
  const now = Date.now();

  const groups = useMemo(() => {
    const completed = items.filter((item) => item.completed);
    const pending = items.filter((item) => !item.completed);
    const overdue = pending.filter((item) => new Date(item.due_date).getTime() < now);
    const upcoming = pending.filter((item) => new Date(item.due_date).getTime() >= now);
    return { all: items, upcoming, overdue, pending, completed };
  }, [items, now]);

  const visibleItems = useMemo(() => {
    if (!isAssignment && filter === "upcoming") return groups.pending.filter((item) => new Date(item.due_date).getTime() >= now);
    if (!isAssignment && filter === "overdue") return groups.pending.filter((item) => new Date(item.due_date).getTime() < now);
    return groups[filter];
  }, [filter, groups, isAssignment, now]);

  function openCreate() {
    setForm(emptyValues);
    setFormError("");
    setFeedback("");
    setFormMode("create");
  }

  function openEdit(item: ManagerItem) {
    setForm({
      title: item.title,
      category: item.category || "",
      description: item.description || "",
      dueDate: localDateTime(item.due_date),
      priority: isTask(item) ? item.priority || "Medium" : "Medium",
      completed: item.completed,
    });
    setFormError("");
    setFeedback("");
    setFormMode(item);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const currentFormMode = formMode;
    if (!currentFormMode) return;
    setFormError("");
    setFeedback("");
    if (!form.title.trim()) return setFormError("Add a short title before saving.");
    if (!form.dueDate) return setFormError("Choose a due date and time.");
    if (form.title.trim().length > 200) return setFormError("Titles can be up to 200 characters.");
    if (form.description.length > 5000) return setFormError("Descriptions can be up to 5,000 characters.");

    setBusy(true);
    try {
      if (isAssignment) {
        const payload: AssignmentInput = {
          title: form.title.trim(),
          category: form.category.trim() || null,
          description: form.description.trim() || null,
          due_date: new Date(form.dueDate).toISOString(),
          completed: form.completed,
        };
        if (currentFormMode === "create") await studentApi.createAssignment(payload);
        else await studentApi.updateAssignment(currentFormMode.id, payload);
      } else {
        const payload: TaskInput = {
          title: form.title.trim(),
          category: form.category.trim() || null,
          description: form.description.trim() || null,
          due_date: new Date(form.dueDate).toISOString(),
          priority: form.priority,
          completed: form.completed,
        };
        if (currentFormMode === "create") await studentApi.createTask(payload);
        else await studentApi.updateTask(currentFormMode.id, payload);
      }
      await onChanged();
      setFormMode(null);
      setFeedback(`${isAssignment ? "Assignment" : "Task"} ${formMode === "create" ? "created" : "updated"} successfully.`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save your changes. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCompletion(item: ManagerItem) {
    setBusy(true);
    setFeedback("");
    setFormError("");
    try {
      if (isTask(item)) await studentApi.updateTask(item.id, { completed: !item.completed });
      else await studentApi.updateAssignment(item.id, { completed: !item.completed });
      await onChanged();
      setFeedback(item.completed ? "Marked as pending." : "Marked as completed.");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not update the status. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteItem(item: ManagerItem) {
    setBusy(true);
    setFormError("");
    try {
      if (isTask(item)) await studentApi.deleteTask(item.id);
      else await studentApi.deleteAssignment(item.id);
      await onChanged();
      setConfirmingDelete(null);
      setFeedback(`${isAssignment ? "Assignment" : "Task"} deleted.`);
    } catch (requestError) {
      setFormError(requestError instanceof Error ? requestError.message : "Could not delete the item. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const filterOptions: Array<{ id: Filter; label: string }> = isAssignment
    ? [
        { id: "upcoming", label: "Upcoming" },
        { id: "overdue", label: "Overdue" },
        { id: "completed", label: "Completed" },
        { id: "all", label: "All" },
      ]
    : [
        { id: "pending", label: "To do" },
        { id: "completed", label: "Completed" },
        { id: "all", label: "All" },
      ];

  return (
    <SectionCard
      title={isAssignment ? "Assignments" : "Your tasks"}
      subtitle={isAssignment ? "Plan your coursework and keep due dates in view." : "Create a small, clear next step and keep it moving."}
      action={<button className="manager-add-button" type="button" onClick={openCreate}>＋ <span>Add {isAssignment ? "assignment" : "task"}</span></button>}
    >
      {feedback && <div className="manager-feedback" role="status">✓ {feedback}</div>}
      {formError && !formMode && <div className="manager-error" role="alert">{formError}</div>}
      {error && <SectionError message={error} />}

      {formMode && (
        <div className="manager-form-overlay" role="presentation">
          <form className="manager-form" onSubmit={save} role="dialog" aria-modal="true" aria-label={`${formMode === "create" ? "Add" : "Edit"} ${isAssignment ? "assignment" : "task"}`}>
            <div className="manager-form-heading">
              <div><span className="form-eyebrow">{formMode === "create" ? "NEW ITEM" : "MAKE A CHANGE"}</span><h3>{formMode === "create" ? `Add ${isAssignment ? "assignment" : "task"}` : `Edit ${isAssignment ? "assignment" : "task"}`}</h3></div>
              <button className="icon-button" type="button" aria-label="Close form" disabled={busy} onClick={() => setFormMode(null)}>×</button>
            </div>
            {formError && <div className="manager-error" role="alert">{formError}</div>}
            <label className="manager-field"><span>Title <b>*</b></span><input autoFocus maxLength={200} required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder={isAssignment ? "e.g. Biology lab report" : "e.g. Review lecture notes"} /></label>
            <label className="manager-field"><span>{isAssignment ? "Subject" : "Category"} <small>Optional</small></span><input maxLength={isAssignment ? 50 : 100} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} placeholder={isAssignment ? "e.g. Biology" : "e.g. Study"} /></label>
            <label className="manager-field"><span>Description <small>Optional</small></span><textarea rows={3} maxLength={5000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Add a few helpful details…" /></label>
            <div className="manager-form-row">
              <label className="manager-field"><span>Due date <b>*</b></span><input type="datetime-local" required value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} /></label>
              {!isAssignment && <label className="manager-field"><span>Priority</span><select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}><option>High</option><option>Medium</option><option>Low</option></select></label>}
            </div>
            {formMode !== "create" && (
              <label className="manager-complete-field"><input type="checkbox" checked={form.completed} onChange={(event) => setForm({ ...form, completed: event.target.checked })} /><span>Mark as completed</span></label>
            )}
            <div className="manager-form-actions"><button className="manager-cancel-button" type="button" disabled={busy} onClick={() => setFormMode(null)}>Cancel</button><button className="manager-save-button" type="submit" disabled={busy}>{busy ? "Saving…" : formMode === "create" ? "Create" : "Save changes"}</button></div>
          </form>
        </div>
      )}

      <div className="manager-toolbar">
        <div className="manager-filters" role="tablist" aria-label={`${isAssignment ? "Assignment" : "Task"} filters`}>
          {filterOptions.map((option) => (
            <button type="button" role="tab" aria-selected={filter === option.id} className={filter === option.id ? "selected" : ""} key={option.id} onClick={() => setFilter(option.id)}>
              {option.label}<span>{groups[option.id].length}</span>
            </button>
          ))}
        </div>
      </div>

      {loading && items.length === 0 ? <LoadingRows count={2} /> : visibleItems.length === 0 ? (
        <EmptyState
          title={isAssignment
            ? (filter === "overdue" ? "Nothing overdue" : filter === "completed" ? "No completed assignments yet" : filter === "upcoming" ? "No upcoming assignments" : "Your assignment list is clear")
            : (filter === "completed" ? "No completed tasks yet" : filter === "upcoming" ? "No upcoming tasks" : filter === "overdue" ? "No overdue tasks" : "No tasks to do")}
          message={isAssignment ? "Add an assignment to keep all your coursework and due dates together." : "Add a task whenever you are ready for your next small step."}
        />
      ) : (
        <div className="manager-list">
          {visibleItems.map((item) => {
            const overdue = !item.completed && new Date(item.due_date).getTime() < now;
            const task = isTask(item);
            return (
              <article className={`manager-item${item.completed ? " is-complete" : ""}${overdue ? " is-overdue" : ""}`} key={`${kind}-${item.id}`}>
                <button className={`manager-check${item.completed ? " checked" : ""}`} type="button" aria-label={item.completed ? `Mark ${item.title} pending` : `Mark ${item.title} completed`} disabled={busy} onClick={() => void toggleCompletion(item)}>{item.completed ? "✓" : ""}</button>
                <div className="manager-item-copy"><strong>{item.title}</strong><span>{item.category || (task ? "Task" : "Assignment")}{item.description ? ` · ${item.description}` : ""}</span></div>
                {task && <PriorityPill priority={item.priority} />}
                <span className={`manager-status${item.completed ? " completed" : overdue ? " overdue" : " upcoming"}`}>{item.completed ? "Completed" : overdue ? "Overdue" : "Upcoming"}</span>
                <DateLabel value={item.due_date} />
                {confirmingDelete === item.id ? (
                  <div className="delete-confirm" role="group" aria-label={`Confirm deleting ${item.title}`}><span>Delete?</span><button type="button" disabled={busy} onClick={() => void deleteItem(item)}>Yes</button><button type="button" disabled={busy} onClick={() => setConfirmingDelete(null)}>No</button></div>
                ) : (
                  <div className="manager-actions"><button type="button" disabled={busy} aria-label={`Edit ${item.title}`} onClick={() => openEdit(item)}>Edit</button><button className="delete-link" type="button" disabled={busy} aria-label={`Delete ${item.title}`} onClick={() => setConfirmingDelete(item.id)}>Delete</button></div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
