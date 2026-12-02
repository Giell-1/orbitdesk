"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import AuthLoadingOverlay from "@/components/auth-loading-overlay";
import OdIcon from "@/components/od-icon";
import { loginAction } from "@/lib/auth-actions";
import {
  validateLogin,
  validateLoginEmail,
  validateLoginPassword,
  type LoginErrors,
} from "@/lib/auth-validation";

type LoginField = keyof LoginErrors;

export default function LoginForm() {
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [touched, setTouched] = useState<Partial<Record<LoginField, boolean>>>({});
  const submittingRef = useRef(false);

  function validateField(field: LoginField, value: string) {
    const message =
      field === "email" ? validateLoginEmail(value) : validateLoginPassword(value);
    setErrors((previous) => ({ ...previous, [field]: message }));
  }

  function handleBlur(field: LoginField, value: string) {
    setTouched((previous) => ({ ...previous, [field]: true }));
    validateField(field, value);
  }

  function handleChange(field: LoginField, value: string) {
    if (touched[field]) validateField(field, value);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // A second submit can slip in before React disables the button.
    if (submittingRef.current) {
      event.preventDefault();
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);
    const nextErrors = validateLogin({
      email: String(data.get("email") ?? ""),
      password: String(data.get("password") ?? ""),
    });

    if (nextErrors.email || nextErrors.password) {
      event.preventDefault();
      setErrors(nextErrors);
      setTouched({ email: true, password: true });
      const firstInvalid = nextErrors.email ? "#login-email" : "#login-password";
      form.querySelector<HTMLInputElement>(firstInvalid)?.focus();
      return;
    }

    submittingRef.current = true;
    setLoading(true);
  }

  return (
    <>
      <form
        action={loginAction}
        className="od-auth-form"
        onSubmit={handleSubmit}
        aria-busy={loading}
        noValidate
      >
        <div className="od-auth-field">
          <label className="od-auth-label" htmlFor="login-email">
            Email address
          </label>
          <div
            className="od-auth-control"
            data-state={errors.email ? "invalid" : touched.email ? "valid" : undefined}
          >
            <OdIcon name="mail" size={16} />
            <input
              className="od-auth-input"
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              placeholder="you@organization.com"
              required
              disabled={loading}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              onBlur={(event) => handleBlur("email", event.currentTarget.value)}
              onChange={(event) => handleChange("email", event.currentTarget.value)}
            />
          </div>
          {errors.email && (
            <small className="od-auth-field-error" id="login-email-error" role="alert">
              {errors.email}
            </small>
          )}
        </div>

        <div className="od-auth-field">
          <label className="od-auth-label" htmlFor="login-password">
            Password
          </label>
          <div
            className="od-auth-control"
            data-state={
              errors.password ? "invalid" : touched.password ? "valid" : undefined
            }
          >
            <OdIcon name="lock" size={16} />
            <input
              className="od-auth-input"
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              required
              disabled={loading}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                [errors.password ? "login-password-error" : null, capsLock ? "login-caps-hint" : null]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              onKeyUp={(event) => setCapsLock(event.getModifierState("CapsLock"))}
              onKeyDown={(event) => setCapsLock(event.getModifierState("CapsLock"))}
              onBlur={(event) => handleBlur("password", event.currentTarget.value)}
              onChange={(event) => handleChange("password", event.currentTarget.value)}
            />
            <button
              type="button"
              className="od-auth-toggle"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword(!showPassword)}
              disabled={loading}
            >
              <span className="od-auth-toggle-label" key={showPassword ? "hide" : "show"}>
                {showPassword ? "Hide" : "Show"}
              </span>
            </button>
          </div>
          {capsLock && (
            <small className="od-auth-caps" id="login-caps-hint">
              Caps Lock is on.
            </small>
          )}
          {errors.password && (
            <small className="od-auth-field-error" id="login-password-error" role="alert">
              {errors.password}
            </small>
          )}
        </div>

        <div className="od-auth-options">
          <label className="od-auth-check">
            <input type="checkbox" name="remember" defaultChecked disabled={loading} />
            <span>Remember me</span>
          </label>
          <Link className="od-auth-forgot" href="/forgot-password">
            Forgot password?
          </Link>
        </div>

        <button
          className={`od-auth-submit${loading ? " is-loading" : ""}`}
          type="submit"
          disabled={loading}
        >
          <span>{loading ? "Signing in..." : "Sign in"}</span>
          <span className="od-auth-submit-arrow" aria-hidden="true">
            {loading ? <span className="od-auth-spinner" /> : "→"}
          </span>
        </button>

        <div className="od-auth-meta">
          <span>
            <i /> Encrypted session
          </span>
          <span>Access controlled</span>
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
