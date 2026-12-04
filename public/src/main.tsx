import "./style.css";
import { createRoot } from "react-dom/client";
import { BrowserRouter as Router, Route, Routes, Navigate, useNavigate } from "react-router-dom";
import AuthLayout from "./layouts/AuthLayout";
import DashboardLayout from "./layouts/DashboardLayout";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import AssignmentsPage from "./pages/AssignmentsPage";
import TasksPage from "./pages/TasksPage";
import OpportunitiesPage from "./pages/OpportunitiesPage";
import ScholarshipsPage from "./pages/ScholarshipsPage";
import ProfilePage from "./pages/ProfilePage";
import AiChatPage from "./pages/AiChatPage";
import { useAuth } from "./context/AuthContext";

function PublicRoute({ element, path }: { element: any; path: string }) {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" />;
  return <Route path={path} element={element} />;
}

function PrivateRoute({ element, path }: { element: any; path: string }) {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" />;
  return <Route path={path} element={element} />;
}

function App() {
  const { user, loading } = useAuth();

  if (loading) return <div>Loading...</div>;

  return (
    <Router>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="assignments" element={<AssignmentsPage />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="opportunities" element={<OpportunitiesPage />} />
          <Route path="scholarships" element={<ScholarshipsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="ai-chat" element={<AiChatPage />} />
        </Route>
      </Routes>
    </Router>
  );
}

createRoot(document.getElementById("root")!).render(<App />);