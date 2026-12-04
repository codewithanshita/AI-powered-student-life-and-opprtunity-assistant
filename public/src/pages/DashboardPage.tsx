import { useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { getDashboardData } from "../api";
import { useNavigate, Navigate } from "react-router-dom";

function DashboardPage() {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) return <Navigate to="/login" />;

  useEffect(() => {
    async function loadDashboard() {
      try {
        const res = await getDashboardData();
        console.log("Dashboard data loaded:", res);
      } catch (e) {
        console.error("Failed to load dashboard", e);
      }
    }
    loadDashboard();
  }, []);

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Dashboard</h1>
      <p className="text-gray-600 mb-6">Welcome back, {user?.name}</p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg p-6 border-l-4 border-primary">
          <h3 className="text-lg font-medium mb-2">Upcoming Deadlines</h3>
          <p className="text-sm text-gray-500">No upcoming deadlines</p>
        </div>
        <div className="bg-white rounded-lg p-6 border-l-4 border-primary">
          <h3 className="text-lg font-medium mb-2">Pending Assignments</h3>
          <p className="text-sm text-gray-500">No pending assignments</p>
        </div>
        <div className="bg-white rounded-lg p-6 border-l-4 border-primary">
          <h3 className="text-lg font-medium mb-2">Saved Opportunities</h3>
          <p className="text-sm text-gray-500">No saved opportunities</p>
        </div>
      </div>
    </div>
  );
}

export default DashboardPage;