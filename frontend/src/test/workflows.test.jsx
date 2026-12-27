import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/endpoints", () => ({
  datasetsApi: {
    list: vi.fn(),
    upload: vi.fn(),
    remove: vi.fn(),
  },
  modelsApi: {
    list: vi.fn(),
    create: vi.fn(),
    activate: vi.fn(),
    remove: vi.fn(),
  },
  predictionsApi: {
    list: vi.fn(),
    create: vi.fn(),
  },
  usersApi: {
    list: vi.fn(),
    update: vi.fn(),
    updateRole: vi.fn(),
    updateStatus: vi.fn(),
  },
  auditApi: {
    list: vi.fn(),
  },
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

import {
  auditApi,
  authApi,
  datasetsApi,
  modelsApi,
  predictionsApi,
  usersApi,
} from "../services/endpoints";
import { requestTokenRefresh } from "../services/api";
import { AuthProvider } from "../context/AuthContext";
import { ToastProvider } from "../context/ToastContext";
import DatasetsPage from "../pages/DatasetsPage";
import PredictPage from "../pages/PredictPage";
import PredictionsHistoryPage from "../pages/PredictionsHistoryPage";
import AdminUsersPage from "../pages/admin/AdminUsersPage";
import AdminModelsPage from "../pages/admin/AdminModelsPage";
import AdminAuditPage from "../pages/admin/AdminAuditPage";

const SAMPLE_DATASET = {
  id: 7,
  user_id: 2,
  filename: "synthetic_eeg.bdf",
  file_size: 260000,
  file_format: "bdf",
  created_at: "2026-12-26T05:00:00Z",
};

const SAMPLE_PREDICTION = {
  id: 42,
  user_id: 2,
  model_id: 1,
  predicted_class: "Healthy",
  probability: 0.784,
  created_at: "2026-12-26T06:00:00Z",
  input_metadata: {
    dataset_id: 7,
    filename: "synthetic_eeg.bdf",
    model_name: "CNN-Transformer",
    model_version: "1.0",
    epochs_processed: 5,
    participant_probabilities: { Healthy: 0.784, ADHD: 0.216 },
    qc: {
      original_sampling_rate_hz: 250,
      processed_sampling_rate_hz: 250,
      recording_duration_seconds: 20,
      epochs_created: 5,
      qc_flagged_epochs: 1,
      qc_flagged_percentage: 20,
      qc_threshold_peak_to_peak_uv: 200,
      qc_policy: "Flag only; epochs are not automatically discarded.",
      channels_used: ["Fp1", "Fp2", "Cz"],
    },
  },
};

function renderPage(ui) {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <AuthProvider skipInitialRefresh>{ui}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("Datasets, Predictions & Admin Workflows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders dataset listing and handles API error with retry", async () => {
    datasetsApi.list
      .mockRejectedValueOnce({
        response: { data: { detail: "Database temporarily unavailable" } },
      })
      .mockResolvedValueOnce([SAMPLE_DATASET]);

    const user = userEvent.setup();
    renderPage(<DatasetsPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Database temporarily unavailable"
    );
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText("synthetic_eeg.bdf")).toBeInTheDocument();
  });

  it("validates required channels.tsv and uploads BDF dataset", async () => {
    datasetsApi.list.mockResolvedValue([]);
    datasetsApi.upload.mockResolvedValue(SAMPLE_DATASET);

    const user = userEvent.setup();
    renderPage(<DatasetsPage />);

    await screen.findByText(/no datasets uploaded yet/i);
    await user.click(screen.getByRole("button", { name: /upload dataset/i }));

    const bdfFile = new File(["bdf-bytes"], "synthetic_eeg.bdf", {
      type: "application/octet-stream",
    });
    const tsvFile = new File(["name\ttype\nFp1\tEEG"], "channels.tsv", {
      type: "text/tab-separated-values",
    });

    const eegInput = document.getElementById("eeg-file-input");
    fireEvent.change(eegInput, { target: { files: [bdfFile] } });

    // Submitting without channels.tsv should show client validation error
    await user.click(screen.getByRole("button", { name: /upload recording/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/channels\.tsv/i);
    expect(datasetsApi.upload).not.toHaveBeenCalled();

    const tsvInput = document.getElementById("channels-file-input");
    fireEvent.change(tsvInput, { target: { files: [tsvFile] } });

    await user.click(screen.getByRole("button", { name: /upload recording/i }));

    await waitFor(() => {
      expect(datasetsApi.upload).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText("synthetic_eeg.bdf")).toBeInTheDocument();
  });

  it("submits prediction and displays class probabilities, epochs, QC, and disclaimer", async () => {
    datasetsApi.list.mockResolvedValue([SAMPLE_DATASET]);
    modelsApi.list.mockResolvedValue([
      { id: 1, model_name: "CNN-Transformer", version: "1.0", is_active: true },
    ]);
    predictionsApi.create.mockResolvedValue(SAMPLE_PREDICTION);

    const user = userEvent.setup();
    renderPage(<PredictPage />);

    const filenameMatches = await screen.findAllByText("synthetic_eeg.bdf");
    expect(filenameMatches.length).toBeGreaterThanOrEqual(1);
    await user.click(
      screen.getByRole("button", { name: /submit prediction request/i })
    );

    expect(await screen.findByText(/Full Analysis · Prediction #42/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Healthy" })).toBeInTheDocument();
    expect(screen.getByText("Healthy probability")).toBeInTheDocument();
    expect(screen.getByText("ADHD probability")).toBeInTheDocument();
    expect(screen.getByText("78.40% confidence")).toBeInTheDocument();
    expect(screen.getByText("1 (20%)")).toBeInTheDocument();
    expect(screen.getAllByText(/not a clinical diagnosis/i).length).toBeGreaterThanOrEqual(1);
  });

  it("filters prediction history and opens detail modal", async () => {
    predictionsApi.list.mockResolvedValue([
      SAMPLE_PREDICTION,
      {
        ...SAMPLE_PREDICTION,
        id: 43,
        predicted_class: "ADHD",
        probability: 0.612,
      },
      {
        ...SAMPLE_PREDICTION,
        id: 44,
        predicted_class: "class_0",
        probability: 0.701,
        input_metadata: {
          ...SAMPLE_PREDICTION.input_metadata,
          participant_probabilities: { class_0: 0.701, class_1: 0.299 },
        },
      },
    ]);

    const user = userEvent.setup();
    renderPage(<PredictionsHistoryPage />);

    expect(await screen.findByText("#42")).toBeInTheDocument();
    expect(screen.getByText("#43")).toBeInTheDocument();
    expect(screen.getByText("#44")).toBeInTheDocument();

    // Legacy class_0 rows are normalized to Healthy and match the Healthy filter.
    await user.selectOptions(
      screen.getByLabelText(/filter by predicted class/i),
      "Healthy"
    );
    expect(screen.getByText("#42")).toBeInTheDocument();
    expect(screen.getByText("#44")).toBeInTheDocument();
    expect(screen.queryByText("#43")).not.toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText(/filter by predicted class/i),
      "ADHD"
    );
    expect(screen.queryByText("#42")).not.toBeInTheDocument();
    expect(screen.queryByText("#44")).not.toBeInTheDocument();
    expect(screen.getByText("#43")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /view prediction 43/i }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Prediction #43");
    expect(screen.getByRole("dialog")).toHaveTextContent("ADHD");
  });

  it("renders Admin model registry and registers a new model", async () => {
    modelsApi.list.mockResolvedValue([
      {
        id: 1,
        model_name: "CNN-Transformer",
        version: "1.0",
        is_active: true,
        created_at: "2026-12-25T10:00:00Z",
      },
    ]);
    modelsApi.create.mockResolvedValue({
      id: 2,
      model_name: "CNN-Transformer",
      version: "1.1",
      is_active: false,
      created_at: "2026-12-26T10:00:00Z",
    });

    const user = userEvent.setup();
    renderPage(<AdminModelsPage />);

    expect(await screen.findByText("v1.0")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /register model/i }));

    await user.type(screen.getByLabelText(/model name/i), "CNN-Transformer");
    await user.type(screen.getByLabelText(/version/i), "1.1");
    await user.type(
      screen.getByLabelText(/artifact path/i),
      "ml_model/artifacts/model_v11.pth"
    );

    const submitButtons = screen.getAllByRole("button", { name: /register model/i });
    await user.click(submitButtons[submitButtons.length - 1]);

    expect(await screen.findByText("v1.1")).toBeInTheDocument();
    expect(modelsApi.create).toHaveBeenCalledWith({
      model_name: "CNN-Transformer",
      version: "1.1",
      model_path: "ml_model/artifacts/model_v11.pth",
    });
  });

  it("renders Admin users table and allows role changes", async () => {
    requestTokenRefresh.mockResolvedValue("admin-tok");
    authApi.me.mockResolvedValue({
      id: 1,
      name: "Admin One",
      email: "admin@neuro.edu",
      role_id: 1,
      role_name: "Admin",
      is_active: true,
    });
    usersApi.list.mockResolvedValue([
      {
        id: 1,
        name: "Admin One",
        email: "admin@neuro.edu",
        role_id: 1,
        role_name: "Admin",
        is_active: true,
      },
      {
        id: 2,
        name: "Bob User",
        email: "bob@neuro.edu",
        role_id: 3,
        role_name: "User",
        is_active: true,
      },
    ]);
    usersApi.updateRole.mockResolvedValue({
      id: 2,
      name: "Bob User",
      email: "bob@neuro.edu",
      role_id: 2,
      role_name: "Researcher",
      is_active: true,
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider skipInitialRefresh={false}>
            <AdminUsersPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const roleSelect = await screen.findByLabelText("Role for Bob User");
    await user.selectOptions(roleSelect, "Researcher");

    await waitFor(() => {
      expect(usersApi.updateRole).toHaveBeenCalledWith(2, "Researcher");
    });
  });

  it("renders Admin audit logs and supports action filtering", async () => {
    auditApi.list.mockResolvedValue([
      {
        id: 1,
        user_id: 2,
        action: "UPLOAD_DATASET",
        resource: "dataset:7",
        created_at: "2026-12-26T05:00:00Z",
      },
    ]);

    const user = userEvent.setup();
    renderPage(<AdminAuditPage />);

    expect(await screen.findByText("UPLOAD_DATASET")).toBeInTheDocument();
    expect(screen.getByText("dataset:7")).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText(/filter action/i), "PREDICTION");
    await user.click(screen.getByRole("button", { name: /^filter$/i }));

    await waitFor(() => {
      expect(auditApi.list).toHaveBeenLastCalledWith({
        skip: 0,
        limit: 25,
        action: "PREDICTION",
      });
    });
  });
});
