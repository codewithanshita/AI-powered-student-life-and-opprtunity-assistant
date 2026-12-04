import { useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { getDashboardData } from "../api";

function HomePage() {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) return null;

  useEffect(() => {
    async function loadDashboard() {
      try {
        const res = await getDashboardData();
        console.log("Dashboard data:", res);
      } catch (e) {
        console.error("Failed to load dashboard", e);
      }
    }
    loadDashboard();
  }, []);

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Welcome to Orbit, {user?.name}</h1>
      <p className="text-gray-600 mb-6">
        Your centralized platform for assignments, tasks, opportunities, and scholarships.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg p-6 hover:shadow-md transition-shadow">
          <div className="text-3xl font-bold text-primary">📋</div>
          <h3 className="mt-2 text-lg">Assignments</h3>
          <p className="mt-2 text-sm text-gray-500">Track your due assignments</p>
        </div>
        <div className="bg-white rounded-lg p-6 hover:shadow-md transition-shadow">
          <div className="text-3xl font-bold text-primary">✅</div>
          <h3 className="mt-2 text-lg">Tasks</h3>
          <p className="mt-2 text-sm text-gray-500">Manage your daily tasks</p>
        </div>
        <div className="bg-white rounded-lg p-6 hover:shadow-md transition-shadow">
          <div className="text-3xl font-bold text-primary">💼</div>
          <h3 className="mt-2 text-lg">Opportunities</h3>
          <p className="mt-2 text-sm text-gray-500">Find internships and jobs</p>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
        <div className="bg-white rounded-lg p-6 hover:shadow-md transition-shadow">
          <div className="text-3xl font-bold text-primary">🎓</div>
          <h3 className="mt-2 text-lg">Scholarships</h3>
          <p className="mt-2 text-sm text-gray-500">Search for funding</p>
        </div>
        <div className="bg-white rounded-lg p-6 hover:shadow-md transition-shadow">
          <div className="text-3xl font-bold text-primary">💬</div>
          <h3 className="mt-2 text-lg">AI Assistant</h3>
          <p className="mt-2 text-sm text-gray-500">Get help with assignments</p>
        </div>
        <div className="bg-white rounded-lg p-6 hover:shadow-md transition-shadow">
          <div className="text-3xl font-bold text-primary">👤</div>
          <h3 className="mt-2 text-lg">Profile</h3>
          <p className="mt-2 text-sm text-gray-500">Update your information</p>
        </div>
      </div>
    </div>
  );
}

export default HomePage;