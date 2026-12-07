export type EditableRecordFields = Record<string, string | boolean | null>;

export type ValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false; message: string };

function isBodyRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasField(value: Record<string, unknown>, field: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, field);
}

function validateCommonFields(
  body: Record<string, unknown>,
  required: boolean,
): ValidationResult<EditableRecordFields> {
  const value: EditableRecordFields = {};

  if (required || hasField(body, "title")) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return { valid: false, message: "A title is required." };
    }
    const title = body.title.trim();
    if (title.length > 200) return { valid: false, message: "Titles must be 200 characters or fewer." };
    value.title = title;
  }

  if (hasField(body, "description")) {
    if (body.description !== null && typeof body.description !== "string") {
      return { valid: false, message: "Description must be text." };
    }
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (description.length > 5000) return { valid: false, message: "Descriptions must be 5,000 characters or fewer." };
    value.description = description || null;
  }

  if (hasField(body, "due_date")) {
    if (typeof body.due_date !== "string" || !body.due_date.trim()) {
      return { valid: false, message: "Choose a valid due date." };
    }
    const timestamp = Date.parse(body.due_date);
    if (!Number.isFinite(timestamp)) return { valid: false, message: "Choose a valid due date." };
    value.due_date = new Date(timestamp).toISOString();
  } else if (required) {
    return { valid: false, message: "A due date is required." };
  }

  if (hasField(body, "completed")) {
    if (typeof body.completed !== "boolean") return { valid: false, message: "Completion status must be true or false." };
    value.completed = body.completed;
  }

  return { valid: true, value };
}

function validateCategory(body: Record<string, unknown>, value: EditableRecordFields, maxLength: number): string | undefined {
  if (!hasField(body, "category")) return undefined;
  if (body.category !== null && typeof body.category !== "string") return "Subject/category must be text.";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  if (category.length > maxLength) return `Subject/category must be ${maxLength} characters or fewer.`;
  value.category = category || null;
  return undefined;
}

export function validateAssignmentInput(input: unknown, required = false): ValidationResult<EditableRecordFields> {
  if (!isBodyRecord(input)) return { valid: false, message: "Send assignment details as a JSON object." };
  const common = validateCommonFields(input, required);
  if (!common.valid) return common;
  const categoryError = validateCategory(input, common.value, 50);
  if (categoryError) return { valid: false, message: categoryError };
  if (required) common.value.completed = typeof input.completed === "boolean" ? input.completed : false;
  if (!required && Object.keys(common.value).length === 0) {
    return { valid: false, message: "Change at least one assignment field." };
  }
  return common;
}

export function validateTaskInput(input: unknown, required = false): ValidationResult<EditableRecordFields> {
  if (!isBodyRecord(input)) return { valid: false, message: "Send task details as a JSON object." };
  const common = validateCommonFields(input, required);
  if (!common.valid) return common;
  const categoryError = validateCategory(input, common.value, 100);
  if (categoryError) return { valid: false, message: categoryError };

  if (hasField(input, "priority")) {
    if (typeof input.priority !== "string" || !["High", "Medium", "Low"].includes(input.priority)) {
      return { valid: false, message: "Choose High, Medium, or Low priority." };
    }
    common.value.priority = input.priority;
  } else if (required) {
    common.value.priority = "Medium";
  }

  if (required) common.value.completed = typeof input.completed === "boolean" ? input.completed : false;
  if (!required && Object.keys(common.value).length === 0) {
    return { valid: false, message: "Change at least one task field." };
  }
  return common;
}

function validateOptionalText(
  body: Record<string, unknown>,
  field: string,
  label: string,
  maxLength: number,
  target: EditableRecordFields,
): string | undefined {
  if (!hasField(body, field)) return undefined;
  const raw = body[field];
  if (raw !== null && typeof raw !== "string") return `${label} must be text.`;
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (trimmed.length > maxLength) return `${label} must be ${maxLength} characters or fewer.`;
  target[field] = trimmed || null;
  return undefined;
}

function validateDeadline(body: Record<string, unknown>, required: boolean, target: EditableRecordFields): string | undefined {
  if (hasField(body, "deadline")) {
    if (typeof body.deadline !== "string" || !body.deadline.trim()) return "Choose a valid deadline.";
    const timestamp = Date.parse(body.deadline);
    if (!Number.isFinite(timestamp)) return "Choose a valid deadline.";
    target.deadline = new Date(timestamp).toISOString();
    return undefined;
  }
  return required ? "A deadline is required." : undefined;
}

export function validateOpportunityInput(input: unknown, required = false): ValidationResult<EditableRecordFields> {
  if (!isBodyRecord(input)) return { valid: false, message: "Send opportunity details as a JSON object." };
  const value: EditableRecordFields = {};

  if (required || hasField(input, "title")) {
    if (typeof input.title !== "string" || !input.title.trim()) return { valid: false, message: "A title is required." };
    const title = input.title.trim();
    if (title.length > 200) return { valid: false, message: "Titles must be 200 characters or fewer." };
    value.title = title;
  }

  const deadlineError = validateDeadline(input, required, value);
  if (deadlineError) return { valid: false, message: deadlineError };

  for (const [field, label, max] of [
    ["description", "Description", 5000],
    ["source", "Source", 100],
    ["category", "Category", 50],
    ["eligibility", "Eligibility", 2000],
    ["location", "Location", 200],
    ["link", "Link", 1000],
  ] as const) {
    const err = validateOptionalText(input, field, label, max, value);
    if (err) return { valid: false, message: err };
  }

  if (!required && Object.keys(value).length === 0) {
    return { valid: false, message: "Change at least one opportunity field." };
  }
  return { valid: true, value };
}

export function validateScholarshipInput(input: unknown, required = false): ValidationResult<EditableRecordFields> {
  if (!isBodyRecord(input)) return { valid: false, message: "Send scholarship details as a JSON object." };
  const value: EditableRecordFields = {};

  if (required || hasField(input, "name")) {
    if (typeof input.name !== "string" || !input.name.trim()) return { valid: false, message: "A scholarship name is required." };
    const name = input.name.trim();
    if (name.length > 200) return { valid: false, message: "Scholarship names must be 200 characters or fewer." };
    value.name = name;
  }

  const deadlineError = validateDeadline(input, required, value);
  if (deadlineError) return { valid: false, message: deadlineError };

  for (const [field, label, max] of [
    ["provider", "Provider", 200],
    ["description", "Description", 5000],
    ["eligibility", "Eligibility", 2000],
    ["documents", "Documents", 2000],
    ["amount", "Amount", 100],
    ["state", "State", 50],
    ["category", "Category", 100],
    ["link", "Link", 1000],
  ] as const) {
    const err = validateOptionalText(input, field, label, max, value);
    if (err) return { valid: false, message: err };
  }

  if (!required && Object.keys(value).length === 0) {
    return { valid: false, message: "Change at least one scholarship field." };
  }
  return { valid: true, value };
}
