export const APPLICATION_STATUSES = ["Interested", "Applied", "Shortlisted", "Rejected", "Selected"] as const;
export type ApplicationStatus = typeof APPLICATION_STATUSES[number];

export function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return typeof value === "string" && APPLICATION_STATUSES.includes(value as ApplicationStatus);
}

export function parseCatalogId(value: string): number | undefined {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export function validTrackingPatch(body: unknown): body is { saved?: boolean; application_status?: ApplicationStatus | null } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const patch = body as Record<string, unknown>;
  const allowed = ["saved", "application_status"];
  if (!Object.keys(patch).length || Object.keys(patch).some((key) => !allowed.includes(key))) return false;
  if (Object.prototype.hasOwnProperty.call(patch, "saved") && typeof patch.saved !== "boolean") return false;
  if (Object.prototype.hasOwnProperty.call(patch, "application_status") && patch.application_status !== null && !isApplicationStatus(patch.application_status)) return false;
  return true;
}
