import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { getScholarships, createScholarship, updateScholarshipTracking } from "../api";
import { useNavigate, Navigate } from "react-router-dom";

function ScholarshipsPage() {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) return <Navigate to="/login" />;

  const [scholarships, setScholarships] = useState<any[]>([]);
  const [newName, setNewName] = useState("");
  const [newProvider, setNewProvider] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newDeadline, setNewDeadline] = useState("");
  const [newEligibility, setNewEligibility] = useState("");
  const [newDocuments, setNewDocuments] = useState("");
  const [newState, setNewState] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await getScholarships();
        if (res.success && res.data) setScholarships(res.data);
      } catch (e) {
        setError("Failed to load scholarships");
      }
    }
    load();
  }, []);

  const handleCreate = async () => {
    setError(null);
    try {
      await createScholarship({ name: newName, provider: newProvider, description: newDescription, eligibility: newEligibility, documents: newDocuments, deadline: newDeadline, amount: newAmount, state: newState, category: newCategory });
      setNewName(""); setNewProvider(""); setNewDescription(""); setNewAmount(""); setNewDeadline(""); setNewEligibility(""); setNewDocuments(""); setNewState(""); setNewCategory("");
    } catch (e) {
      setError("Failed to create scholarship");
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Scholarships</h1>
      {error && <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-3 mb-4 rounded-md">{error}</div>}
      <div className="bg-white rounded-lg p-6 mb-6">
        <h2 className="text-lg font-medium mb-4">Add Scholarship</h2>
        <form onSubmit={(e) => { e.preventDefault(); handleCreate(); }}>
          <div><input placeholder="Name" value={newName} onChange={(e) => setNewName(e.target.value)} required className="w-full px-3 py-2 border rounded" /></div>
          <div><input placeholder="Provider" value={newProvider} onChange={(e) => setNewProvider(e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
          <div><textarea placeholder="Description" value={newDescription} onChange={(e) => setNewDescription(e.target.value)} rows={3} className="w-full px-3 py-2 border rounded"></textarea></div>
          <div><input placeholder="Amount" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
          <div><input placeholder="Deadline" value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} type="date" className="w-full px-3 py-2 border rounded" /></div>
          <div><input placeholder="Eligibility" value={newEligibility} onChange={(e) => setNewEligibility(e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
          <div><textarea placeholder="Documents" value={newDocuments} onChange={(e) => setNewDocuments(e.target.value)} rows={2} className="w-full px-3 py-2 border rounded"></textarea></div>
          <div>
            <label className="block text-sm font-medium mb-2">State</label>
            <input placeholder="State" value={newState} onChange={(e) => setNewState(e.target.value)} className="w-full px-3 py-2 border rounded" />
          </div>
          <div><input placeholder="Category" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
          <button type="submit" className="w-full py-2 bg-primary text-white rounded-md hover:bg-primary/90 font-medium">Create</button>
        </form>
      </div>
      {scholarships.length === 0 ? <p className="text-gray-500">No scholarships found.</p> : null}
    </div>
  );
}

export default ScholarshipsPage;