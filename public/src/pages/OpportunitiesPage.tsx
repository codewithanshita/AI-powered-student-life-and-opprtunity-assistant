import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { getOpportunities, createOpportunity, updateOpportunityTracking } from "../api";
import { useNavigate, Navigate } from "react-router-dom";

function OpportunitiesPage() {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) return <Navigate to="/login" />;

  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newSource, setNewSource] = useState("");
  const [newDeadline, setNewDeadline] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newEligibility, setNewEligibility] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await getOpportunities();
        if (res.success && res.data) setOpportunities(res.data);
      } catch (e) {
        setError("Failed to load opportunities");
      }
    }
    load();
  }, []);

  const handleCreate = async () => {
    setError(null);
    try {
      await createOpportunity({ title: newTitle, description: newDescription, source: newSource, deadline: newDeadline, category: newCategory, eligibility: newEligibility, location: newLocation, link: "" });
      setNewTitle(""); setNewDescription(""); setNewSource(""); setNewDeadline(""); setNewCategory(""); setNewEligibility(""); setNewLocation("");
    } catch (e) {
      setError("Failed to create opportunity");
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Opportunities</h1>
      {error && <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-3 mb-4 rounded-md">{error}</div>}
      <div className="bg-white rounded-lg p-6 mb-6">
        <h2 className="text-lg font-medium mb-4">Add Opportunity</h2>
        <form onSubmit={(e) => { e.preventDefault(); handleCreate(); }}>
          <div><input placeholder="Title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required className="w-full px-3 py-2 border rounded" /></div>
          <div><textarea placeholder="Description" value={newDescription} onChange={(e) => setNewDescription(e.target.value)} rows={3} className="w-full px-3 py-2 border rounded"></textarea></div>
          <div><input placeholder="Source" value={newSource} onChange={(e) => setNewSource(e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
          <div><input placeholder="Deadline" value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} type="date" className="w-full px-3 py-2 border rounded" /></div>
          <div><input placeholder="Category" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
          <div><input placeholder="Eligibility" value={newEligibility} onChange={(e) => setNewEligibility(e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
          <div><input placeholder="Location" value={newLocation} onChange={(e) => setNewLocation(e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
          <button type="submit" className="w-full py-2 bg-primary text-white rounded-md hover:bg-primary/90 font-medium">Create</button>
        </form>
      </div>
      {opportunities.length === 0 ? <p className="text-gray-500">No opportunities found.</p> : null}
    </div>
  );
}

export default OpportunitiesPage;