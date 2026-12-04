import { useState, type FormEvent } from "react";
import { studentApi } from "./studentApi";
import type { StudentProfile } from "./types";

interface ProfileEditorProps {
  profile: StudentProfile;
  onClose: () => void;
  onSaved: (profile: StudentProfile) => void;
}

export default function ProfileEditor({ profile, onClose, onSaved }: ProfileEditorProps) {
  const [name, setName] = useState(profile.name);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const updatedName = name.trim();
    if (!updatedName) {
      setError("Enter your name to save your profile.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      onSaved(await studentApi.updateProfile(updatedName));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "We could not update your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="manager-form-overlay" role="presentation">
      <form className="manager-form" onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
        <div className="manager-form-heading">
          <div><span className="form-eyebrow">YOUR ACCOUNT</span><h2 id="profile-editor-title">Edit profile</h2></div>
          <button className="icon-button" type="button" aria-label="Close profile editor" disabled={saving} onClick={onClose}>×</button>
        </div>
        {error && <div className="manager-error" role="alert">{error}</div>}
        <label className="manager-field">
          <span>Full name</span>
          <input autoFocus autoComplete="name" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label className="manager-field">
          <span>Email address</span>
          <input type="email" value={profile.email} readOnly aria-describedby="profile-email-note" />
          <small id="profile-email-note" className="profile-field-note">Email changes are not currently supported.</small>
        </label>
        <div className="manager-form-actions">
          <button className="manager-cancel-button" type="button" disabled={saving} onClick={onClose}>Cancel</button>
          <button className="manager-save-button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save profile"}</button>
        </div>
      </form>
    </div>
  );
}
