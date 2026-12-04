import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { getCurrentUser, updateUserProfile } from "../api";
import { useNavigate, Navigate } from "react-router-dom";

function ProfilePage() {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) return <Navigate to="/login" />;

  const [name, setName] = useState(user?.name || "");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await getCurrentUser();
        if (res.success && res.data) {
          setName(res.data.name);
        }
        setLoading(false);
      } catch (e) {
        setError("Failed to load profile");
        setLoading(false);
      }
    }
    load();
  }, [user?.id]);

  const handleUpdate = async () => {
    setError(null);
    try {
      await updateUserProfile(name);
    } catch (e) {
      setError("Failed to update profile");
      console.error(e);
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Profile</h1>
      {error && <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-3 mb-4 rounded-md">{error}</div>}
      {loading ? (
        <p className="text-gray-500">Loading profile...</p>
      ) : (
        <div className="bg-white rounded-lg p-6 mb-6">
          <h2 className="text-lg font-medium mb-4">Update Profile</h2>
          <form onSubmit={(e) => { e.preventDefault(); handleUpdate(); }}>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>
            <button type="submit" className="w-full py-2 bg-primary text-white rounded-md hover:bg-primary/90 font-medium">
              Update Profile
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default ProfilePage;