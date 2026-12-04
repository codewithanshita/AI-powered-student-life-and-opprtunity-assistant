import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { getAssignments, createAssignment } from "../api";
import { useNavigate, Navigate } from "react-router-dom";

function AssignmentsPage() {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) return <Navigate to="/login" />;

  const [assignments, setAssignments] = useState<any[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await getAssignments();
        if (res.success && res.data) setAssignments(res.data);
      } catch (e) {
        setError("Failed to load assignments");
      }
    }
    load();
  }, []);

  const handleCreate = async () => {
    setError(null);
    try {
      await createAssignment({ title: newTitle, description: newDescription, due_date: newDueDate, category: newCategory });
      setNewTitle(""); setNewDescription(""); setNewDueDate(""); setNewCategory("");
    } catch (e) {
      setError("Failed to create assignment");
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Assignments</h1>
      {error && <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-3 mb-4 rounded-md">{error}</div>}
      <div className="bg-white rounded-lg p-6 mb-6">
        <h2 className="text-lg font-medium mb-4">Add New Assignment</h2>
        <form onSubmit={(e) => { e.preventDefault(); handleCreate(); }}>
          <div><input placeholder="Title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required className="w-full px-3 py-2 border rounded" /></div>
          <div><textarea placeholder="Description" value={newDescription} onChange={(e) => setNewDescription(e.target.value)} rows={3} className="w-full px-3 py-2 border rounded"></textarea></div>
          <div><input placeholder="Due Date (YYYY-MM-DD)" value={newDueDate} onChange={(e) => setNewDueDate(e.target.value)} type="date" className="w-full px-3 py-2 border rounded" /></div>
          <div><input placeholder="Category" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="w-full px-3 py-2 border rounded" /></div>
          <button type="submit" className="w-full py-2 bg-primary text-white rounded-md hover:bg-primary/90 font-medium">Create</button>
        </form>
      </div>
      {assignments.length === 0 ? <p className="text-gray-500">No assignments found.</p> : null}
    </div>
  );
}

export default AssignmentsPage;