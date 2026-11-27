import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { ROLE_LABELS } from "../lib/constants";
import { Empty } from "./ui";

export default function AuthGuard({ children, minRole = "SALES" }) {
  const user = useAuthStore((s) => s.user);
  const isInitializing = useAuthStore((s) => s.isInitializing);
  const hasRole = useAuthStore((s) => s.hasRole);
  const location = useLocation();

  if (isInitializing) return null;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!hasRole(minRole)) {
    return (
      <div className="page">
        <Empty icon="alert" title="This page is for managers">
          You're signed in as {ROLE_LABELS[user.role] || user.role}. Ask a manager or administrator if you need access.
        </Empty>
      </div>
    );
  }
  return children;
}
