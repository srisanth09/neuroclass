import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/endpoints", () => ({
  datasetsApi: { list: vi.fn() },
  modelsApi: { list: vi.fn() },
  predictionsApi: { list: vi.fn() },
  authApi: {
    me: vi.fn(),
    logout: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
  },
  healthApi: { check: vi.fn().mockResolvedValue({ status: "healthy" }) },
}));

vi.mock("../services/api", () => ({
  requestTokenRefresh: vi.fn(),
  setAccessToken: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
  default: {},
}));

import { authApi, datasetsApi, modelsApi, predictionsApi } from "../services/endpoints";
import { requestTokenRefresh } from "../services/api";
import { AuthProvider } from "../context/AuthContext";
import { ToastProvider } from "../context/ToastContext";
import DashboardPage from "../pages/DashboardPage";
import ProfilePage from "../pages/ProfilePage";

function renderAuthed(ui, userProfile) {
  requestTokenRefresh.mockResolvedValue("tok");
  authApi.me.mockResolvedValue(userProfile);

  return render(
    <MemoryRouter>
      <ToastProvider>
        <AuthProvider skipInitialRefresh={false}>{ui}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("Dashboard & Profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads live statistics for Researcher role", async () => {
    datasetsApi.list.mockResolvedValue([
      {
        id: 1,
        filename: "rec_a.bdf",
        file_format: "bdf",
        file_size: 1024,
        created_at: "2026-12-26T05:00:00Z",
      },
    ]);
    modelsApi.list.mockResolvedValue([
      { id: 1, model_name: "CNN-Transformer", version: "1.0", is_active: true },
    ]);
    predictionsApi.list.mockResolvedValue([
      {
        id: 11,
        model_id: 1,
        predicted_class: "class_0",
        probability: 0.8,
        created_at: "2026-12-26T06:00:00Z",
        input_metadata: { dataset_id: 1 },
      },
    ]);

    renderAuthed(<DashboardPage />, {
      id: 2,
      name: "Dr. Sam",
      email: "sam@neuro.edu",
      role_id: 2,
      role_name: "Researcher",
      is_active: true,
    });

    expect(await screen.findByText("CNN-Transformer")).toBeInTheDocument();
    expect(screen.getByText("Version 1.0")).toBeInTheDocument();
    expect(screen.getByText("rec_a.bdf")).toBeInTheDocument();
    expect(screen.getAllByText("80.0%").length).toBeGreaterThanOrEqual(1);
  });

  it("avoids calling dataset/model endpoints for standard User role", async () => {
    predictionsApi.list.mockResolvedValue([]);

    renderAuthed(<DashboardPage />, {
      id: 3,
      name: "Viewer User",
      email: "viewer@neuro.edu",
      role_id: 3,
      role_name: "User",
      is_active: true,
    });

    expect(await screen.findByText("Restricted")).toBeInTheDocument();
    expect(screen.getByText("No predictions yet")).toBeInTheDocument();
    expect(datasetsApi.list).not.toHaveBeenCalled();
    expect(modelsApi.list).not.toHaveBeenCalled();
  });

  it("displays account details on Profile page", async () => {
    renderAuthed(<ProfilePage />, {
      id: 5,
      name: "Profile Tester",
      email: "profile@neuro.edu",
      role_id: 2,
      role_name: "Researcher",
      is_active: true,
      created_at: "2026-12-20T00:00:00Z",
    });

    expect((await screen.findAllByText("profile@neuro.edu")).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Active Account")).toBeInTheDocument();
    expect(screen.getByText("#5")).toBeInTheDocument();
  });
});
