"use client";

import { useMemo, useState } from "react";
import { registerAction } from "@/lib/auth-actions";
import AuthLoadingOverlay from "@/components/auth-loading-overlay";

function passwordStrength(password: string) {
  let score = 0;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

const strengthLabels = ["Too short", "Weak", "Fair", "Good", "Strong", "Excellent"];

export default function RegisterForm() {
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const strength = useMemo(() => passwordStrength(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;
  const canSubmit = password.length >= 12 && passwordsMatch;

  return (
    <>
      <form
        action={registerAction}
        className="auth-form auth-form-v2 auth-register-form"
        onSubmit={() => setLoading(true)}
        aria-busy={loading}
      >
        <div className="form-field auth-field-v2">
          <label htmlFor="register-name">FULL NAME</label>
          <div className="auth-input-wrap">
            <span className="auth-input-icon">♙</span>
            <input
              id="register-name"
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="Your full name"
              minLength={2}
              maxLength={100}
              required
              disabled={loading}
            />
          </div>
        </div>

        <div className="form-field auth-field-v2">
          <label htmlFor="register-email">ORGANIZATION EMAIL</label>
          <div className="auth-input-wrap">
            <span className="auth-input-icon">✉</span>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@organization.com"
              required
              disabled={loading}
            />
          </div>
        </div>

        <div className="form-field auth-field-v2">
          <label htmlFor="register-password">PASSWORD</label>
          <div className="auth-input-wrap">
            <span className="auth-input-icon">⌑</span>
            <input
              id="register-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 12 characters"
              minLength={12}
              maxLength={72}
              required
              disabled={loading}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              disabled={loading}
            >
              {showPassword ? "HIDE" : "SHOW"}
            </button>
          </div>
          <div className="auth-password-strength" aria-live="polite">
            <div className="auth-strength-bar">
              <span style={{ width: `${(strength / 5) * 100}%` }} />
            </div>
            <small>{password.length === 0 ? "Use 12+ characters" : strengthLabels[strength]}</small>
          </div>
        </div>

        <div className="form-field auth-field-v2">
          <label htmlFor="register-confirm">CONFIRM PASSWORD</label>
          <div className="auth-input-wrap">
            <span className="auth-input-icon">⌑</span>
            <input
              id="register-confirm"
              name="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Enter password again"
              minLength={12}
              maxLength={72}
              required
              disabled={loading}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              aria-label={showConfirmPassword ? "Hide password" : "Show password"}
              disabled={loading}
            >
              {showConfirmPassword ? "HIDE" : "SHOW"}
            </button>
          </div>
          {passwordsMismatch && (
            <small className="auth-match-hint auth-match-error">Passwords do not match.</small>
          )}
          {passwordsMatch && (
            <small className="auth-match-hint auth-match-success">Passwords match.</small>
          )}
        </div>

        <div className="auth-password-rule">
          <span className="auth-rule-icon">i</span>
          Your password must contain at least 12 characters.
        </div>

        <button
          className="auth-submit auth-submit-v2"
          type="submit"
          disabled={loading || !canSubmit}
        >
          <span>{loading ? "Submitting request..." : "Submit registration"}</span>
          <span className="auth-submit-arrow">{loading ? "◌" : "→"}</span>
        </button>

        <div className="auth-form-security">
          <span><i /> SECURE REGISTRATION</span>
          <span>ADMIN APPROVAL REQUIRED</span>
        </div>
      </form>

      {loading && (
        <AuthLoadingOverlay
          title="Creating your account"
          description="Submitting your registration request to the OrbitDesk administrator."
        />
      )}
    </>
  );
}