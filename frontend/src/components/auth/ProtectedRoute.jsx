/**
 * Route guard enforcing authentication and optional role-based access control.
 *
 * Note: Frontend route guards improve UX only; all sensitive operations remain
 * strictly enforced by FastAPI RBAC dependencies on the backend.
 */

import { Navigate, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { EmptyState, LoadingSpinner } from "../ui/FormAndFeedback";
import { Card } from "../ui/Card";
import Button from "../ui/Button";

export default function ProtectedRoute({ children, allowedRoles }) {
  const { isAuthenticated, roleName, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner fullPage label="Restoring secure session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(roleName)) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <Card>
          <EmptyState
            icon={ShieldAlert}
            title="Access Restricted"
            description={`Your current role (${roleName}) does not have permission to view this page. Contact an administrator if you need elevated research access.`}
            action={
              <Button variant="secondary" onClick={() => window.history.back()}>
                Go Back
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  return children;
}
