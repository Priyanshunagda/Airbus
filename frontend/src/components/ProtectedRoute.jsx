import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { ROLE_HOME } from "@/lib/roles";

export default function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();

  if (loading) {
    return (
      <div className="min-h-[60vh] grid place-items-center text-muted-foreground" data-testid="protected-loading">
        Loading...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: pathname + search }} replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role] || "/"} replace />;
  }
  return children;
}
