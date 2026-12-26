import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/endpoints", () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    me: vi.fn(),
    logout: vi.fn(),
  },
  healthApi: {
    check: vi.fn().mockResolvedValue({ status: "healthy" }),
  },
}));

vi.mock("../services/api", () => ({
  requestTokenRefresh: vi.fn(),
  setAccessToken: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
  default: {},
}));

import { authApi } from "../services/endpoints";
import { requestTokenRefresh } from "../services/api";
import { AuthProvider } from "../context/AuthContext";
import { ToastProvider } from "../context/ToastContext";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import ProtectedRoute from "../components/auth/ProtectedRoute";
import Sidebar from "../components/layout/Sidebar";

function renderWithProviders(ui, { initialEntries = ["/"], skipInitialRefresh = true } = {}) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthProvider skipInitialRefresh={skipInitialRefresh}>{ui}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("Authentication, Protected Routes & RBAC Navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("logs in successfully and navigates to the dashboard", async () => {
    authApi.login.mockResolvedValue({ access_token: "acc-123" });
    authApi.me.mockResolvedValue({
      id: 1,
      name: "Dr. Alice",
      email: "alice@neuro.edu",
      role_id: 2,
      role_name: "Researcher",
      is_active: true,
    });

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Dashboard Home</div>} />
      </Routes>,
      { initialEntries: ["/login"] }
    );

    await user.type(screen.getByLabelText(/email address/i), "alice@neuro.edu");
    await user.type(screen.getByLabelText("Password"), "StrongPass@123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText("Dashboard Home")).toBeInTheDocument();
    });
    expect(authApi.login).toHaveBeenCalledWith({
      email: "alice@neuro.edu",
      password: "StrongPass@123",
    });
  });

  it("shows API error message on invalid login credentials", async () => {
    authApi.login.mockRejectedValue({
      response: { data: { detail: "Invalid email or password" } },
    });

    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, { initialEntries: ["/login"] });

    await user.type(screen.getByLabelText(/email address/i), "bad@neuro.edu");
    await user.type(screen.getByLabelText("Password"), "WrongPass");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password"
    );
  });

  it("registers a new user and redirects to login", async () => {
    authApi.register.mockResolvedValue({
      id: 10,
      name: "New User",
      email: "new@neuro.edu",
      role_id: 3,
      role_name: "User",
      is_active: true,
    });

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<div>Login Screen</div>} />
      </Routes>,
      { initialEntries: ["/register"] }
    );

    await user.type(screen.getByLabelText(/full name/i), "New User");
    await user.type(screen.getByLabelText(/email address/i), "new@neuro.edu");
    await user.type(screen.getByLabelText("Password"), "SecurePass@123");
    await user.type(screen.getByLabelText(/confirm password/i), "SecurePass@123");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText("Login Screen")).toBeInTheDocument();
    });
    expect(authApi.register).toHaveBeenCalledWith({
      name: "New User",
      email: "new@neuro.edu",
      password: "SecurePass@123",
    });
  });

  it("validates mismatched passwords on registration without calling API", async () => {
    const user = userEvent.setup();
    renderWithProviders(<RegisterPage />, { initialEntries: ["/register"] });

    await user.type(screen.getByLabelText(/full name/i), "Test User");
    await user.type(screen.getByLabelText(/email address/i), "t@neuro.edu");
    await user.type(screen.getByLabelText("Password"), "Password123!");
    await user.type(screen.getByLabelText(/confirm password/i), "Different123!");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/do not match/i);
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated users away from protected routes", () => {
    renderWithProviders(
      <Routes>
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <div>Secret Workspace</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Please Login</div>} />
      </Routes>,
      { initialEntries: ["/dashboard"] }
    );

    expect(screen.getByText("Please Login")).toBeInTheDocument();
    expect(screen.queryByText("Secret Workspace")).not.toBeInTheDocument();
  });

  it("blocks User role from Admin route and hides Admin/Researcher sidebar links", async () => {
    requestTokenRefresh.mockResolvedValue("fresh-token");
    authApi.me.mockResolvedValue({
      id: 3,
      name: "Basic User",
      email: "basic@neuro.edu",
      role_id: 3,
      role_name: "User",
      is_active: true,
    });

    renderWithProviders(
      <>
        <Sidebar mobileOpen={false} onClose={() => {}} />
        <ProtectedRoute allowedRoles={["Admin"]}>
          <div>Admin Only Console</div>
        </ProtectedRoute>
      </>,
      { initialEntries: ["/admin/users"], skipInitialRefresh: false }
    );

    expect(await screen.findByText("Access Restricted")).toBeInTheDocument();
    expect(screen.queryByText("Admin Only Console")).not.toBeInTheDocument();
    expect(screen.queryByText("Datasets")).not.toBeInTheDocument();
    expect(screen.queryByText("ML Models")).not.toBeInTheDocument();
    expect(screen.getByText("Prediction History")).toBeInTheDocument();
  });

  it("shows Admin navigation and allows logout", async () => {
    requestTokenRefresh.mockResolvedValue("admin-token");
    authApi.me.mockResolvedValue({
      id: 1,
      name: "Platform Admin",
      email: "admin@neuro.edu",
      role_id: 1,
      role_name: "Admin",
      is_active: true,
    });
    authApi.logout.mockResolvedValue({ message: "Logout successful" });

    const user = userEvent.setup();
    renderWithProviders(<Sidebar mobileOpen={false} onClose={() => {}} />, {
      skipInitialRefresh: false,
    });

    expect(await screen.findByText("ML Models")).toBeInTheDocument();
    expect(screen.getByText("Audit Logs")).toBeInTheDocument();
    expect(screen.getByText("Datasets")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /sign out/i }));
    await waitFor(() => {
      expect(authApi.logout).toHaveBeenCalledTimes(1);
    });
  });
});
