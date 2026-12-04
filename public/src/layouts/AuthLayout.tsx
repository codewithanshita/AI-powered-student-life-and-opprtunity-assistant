import { Outlet } from "react-router-dom";
import { Navigate } from "react-router-dom";

function AuthLayout() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-md mx-auto py-12">
        <Outlet />
      </div>
    </div>
  );
}

export default AuthLayout;