/**
 * Account registration page matching the split obsidian/neural-artwork design.
 * New accounts receive the default 'User' role enforced by the FastAPI backend.
 */

import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import AuthShell from "./AuthShell";
import Button from "../components/ui/Button";
import { ErrorAlert, Input } from "../components/ui/FormAndFeedback";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { extractErrorMessage } from "../utils/format";
import { isValidEmail } from "../utils/validation";

export default function RegisterPage() {
  const { register, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreed, setAgreed] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (name.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (!isValidEmail(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!agreed) {
      setError("Please acknowledge the research-use and privacy notice.");
      return;
    }

    setSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password);
      showToast("Account created! Please sign in to continue.", "success");
      navigate("/login", { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, "Registration failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Create Account"
      subtitle="Join the EEG-based ADHD research platform today."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-[#5B9BFF] hover:text-blue-300">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4.5" noValidate>
        <ErrorAlert message={error} />

        {/* Honest role note mirroring backend RBAC defaults */}
        <div className="rounded-lg border border-[#1E2E46] bg-[#0D1626] px-3.5 py-2.5 text-xs text-slate-300">
          New accounts are created with the{" "}
          <span className="font-semibold text-blue-300">User</span> role. An
          administrator can upgrade you to{" "}
          <span className="font-semibold text-teal-300">Researcher</span> for dataset
          uploads and inference.
        </div>

        <Input
          id="register-name"
          label="Full Name"
          uppercaseLabel
          icon={User}
          type="text"
          autoComplete="name"
          placeholder="Dr. Alex Morgan"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <Input
          id="register-email"
          label="Email Address"
          uppercaseLabel
          icon={Mail}
          type="email"
          autoComplete="email"
          placeholder="alex@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        {/* Side-by-side password & confirm matching the reference layout */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="register-password"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-widest text-slate-300"
            >
              Password
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="register-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Min 8 chars"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="block w-full rounded-lg border border-[#253650] bg-[#101A2B] py-2.5 pl-10 pr-10 text-sm text-white placeholder-slate-500 transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-200"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="register-confirm"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-widest text-slate-300"
            >
              Confirm Password
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="register-confirm"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Repeat"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="block w-full rounded-lg border border-[#253650] bg-[#101A2B] py-2.5 pl-10 pr-10 text-sm text-white placeholder-slate-500 transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide repeated entry" : "Show repeated entry"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-200"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#2A3B54] bg-[#101A2B] accent-[#2563EB]"
          />
          <span className="leading-relaxed">
            I acknowledge that NeuroClass is for{" "}
            <span className="font-medium text-[#5B9BFF]">research use only</span> and
            agree to upload only de-identified EEG data with consent.
          </span>
        </label>

        <Button
          type="submit"
          loading={submitting}
          className="mt-2 w-full"
          size="lg"
        >
          <span>Create Account</span>
          {!submitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </Button>
      </form>
    </AuthShell>
  );
}
