"use client";

import { useState } from "react";
import { loginAction } from "@/lib/auth-actions";
import AuthLoadingOverlay from "@/components/auth-loading-overlay";

export default function LoginForm() {
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  return (
    <>
      <form
        action={loginAction}
        className="auth-form auth-form-v2"
        onSubmit={() => setLoading(true)}
        aria-busy={loading}
      >
        <div className="form-field auth-field-v2">
          <label htmlFor="login-email">EMAIL ADDRESS</label>
          <div className="auth-input-wrap">
            <span className="auth-input-icon">✉</span>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              placeholder="you@organization.com"
              required
              disabled={loading}
            />
          </div>
        </div>

        <div className="form-field auth-field-v2">
          <label htmlFor="login-password">PASSWORD</label>
          <div className="auth-input-wrap">
            <span className="auth-input-icon">⌑</span>
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              required
              disabled={loading}
              onKeyUp={(event) => setCapsLock(event.getModifierState("CapsLock"))}
              onKeyDown={(event) => setCapsLock(event.getModifierState("CapsLock"))}
            />
            <button
              type="button"
              className="auth-password-toggle"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword(!showPassword)}
              disabled={loading}
            >
              {showPassword ? "HIDE" : "SHOW"}
            </button>
          </div>
          {capsLock && (
            <small className="auth-caps-hint">Caps Lock is on.</small>
          )}
        </div>

        <button className="auth-submit auth-submit-v2" type="submit" disabled={loading}>
          <span>{loading ? "Authenticating..." : "Access workspace"}</span>
          <span className="auth-submit-arrow">{loading ? "◌" : "→"}</span>
        </button>

        <div className="auth-form-security">
          <span><i /> ENCRYPTED SESSION</span>
          <span>7-DAY SESSION</span>
        </div>
      </form>

      {loading && (
        <AuthLoadingOverlay
          title="Securing your workspace"
          description="Verifying your credentials and preparing your OrbitDesk session."
        />
      )}
    </>
  );
}
