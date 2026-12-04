import React, { useState, useCallback } from "react";
import { studentApi } from "../../../studentApi";
import type { StudentProfile } from "../../../types";

interface StudentProfileSetupProps {
  initialProfile?: StudentProfile;
  onContinue: () => void;
  onSave: (profile: StudentProfile) => void;
}

export function StudentProfileSetup({ initialProfile, onContinue, onSave }: StudentProfileSetupProps) {
  const [formData, setFormData] = useState<Partial<StudentProfile>>({
    name: initialProfile?.name || "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, name: e.target.value });
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const name = formData.name?.trim();
      if (!name) {
        setError("Enter your name to save your profile.");
        return;
      }
      const updatedProfile: StudentProfile = {
        id: initialProfile?.id || 0,
        name: name,
        email: initialProfile?.email || "",
        role: initialProfile?.role,
      };
      await studentApi.updateProfile(name);
      onSave(updatedProfile);
      onContinue();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "We could not update your profile. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="manager-form-overlay" role="dialog" aria-modal="true">
      <div className="manager-form">
        <div className="manager-form-heading">
          <span className="form-eyebrow">MY ACCOUNT</span>
          <h2 id="profile-editor-title">Edit profile</h2>
        </div>
        {error && <div className="manager-error" role="alert">{error}</div>}
        <form
          className="manager-form"
          onSubmit={handleSave}
          role="dialog"
          aria-labelledby="profile-editor-title"
        >
          <label className="manager-field">
            <span>Full name</span>
            <input
              autoFocus
              autoComplete="name"
              maxLength={100}
              value={formData.name || ""}
              onChange={(e) => handleNameChange(e)}
              required
            />
          </label>
          <div className="manager-form-actions">
            <button
              className="manager-cancel-button"
              type="button"
              disabled={saving}
              onClick={() => onContinue()}
            >
              Cancel
            </button>
            <button
              className={`manager-save-button ${saving ? "disabled" : ""}`}
              type="submit"
              disabled={saving}
            >
              {saving ? "Saving…" : "Save profile"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
