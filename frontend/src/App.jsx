/**
 * Root application router configuring public, authenticated, and role-restricted routes.
 */

import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import AppLayout from "./components/layout/AppLayout";

import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import DatasetsPage from "./pages/DatasetsPage";
import PredictPage from "./pages/PredictPage";
import PredictionsHistoryPage from "./pages/PredictionsHistoryPage";
import ProfilePage from "./pages/ProfilePage";
import AdminUsersPage from "./pages/admin/AdminUsersPage";
import AdminModelsPage from "./pages/admin/AdminModelsPage";
import AdminAuditPage from "./pages/admin/AdminAuditPage";
import NotFoundPage from "./pages/NotFoundPage";

function ProtectedPage({ children, allowedRoles }) {
  return (
    <ProtectedRoute allowedRoles={allowedRoles}>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Default redirect sends users to the dashboard (or login if unauthenticated) */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      {/* Public authentication routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Routes accessible to all authenticated users */}
      <Route
        path="/dashboard"
        element={
          <ProtectedPage>
            <DashboardPage />
          </ProtectedPage>
        }
      />
      <Route
        path="/predictions"
        element={
          <ProtectedPage>
            <PredictionsHistoryPage />
          </ProtectedPage>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedPage>
            <ProfilePage />
          </ProtectedPage>
        }
      />

      {/* Researcher and Admin routes */}
      <Route
        path="/datasets"
        element={
          <ProtectedPage allowedRoles={["Admin", "Researcher"]}>
            <DatasetsPage />
          </ProtectedPage>
        }
      />
      <Route
        path="/predict"
        element={
          <ProtectedPage allowedRoles={["Admin", "Researcher"]}>
            <PredictPage />
          </ProtectedPage>
        }
      />

      {/* Admin-only governance routes */}
      <Route
        path="/admin/users"
        element={
          <ProtectedPage allowedRoles={["Admin"]}>
            <AdminUsersPage />
          </ProtectedPage>
        }
      />
      <Route
        path="/admin/models"
        element={
          <ProtectedPage allowedRoles={["Admin"]}>
            <AdminModelsPage />
          </ProtectedPage>
        }
      />
      <Route
        path="/admin/audit-logs"
        element={
          <ProtectedPage allowedRoles={["Admin"]}>
            <AdminAuditPage />
          </ProtectedPage>
        }
      />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
