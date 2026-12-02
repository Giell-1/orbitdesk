"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import AuthLoadingOverlay from "@/components/auth-loading-overlay";
import OdIcon from "@/components/od-icon";
import { registerAction } from "@/lib/auth-actions";
import {
  passwordStrength,
  passwordStrengthLabels,
  validateConfirmPassword,
  validateFullName,
  validateRegistration,
  validateRegistrationDetails,
  validateRegistrationEmail,
  validateRegistrationPassword,
  type RegistrationErrors,
  type RegistrationValues,
} from "@/lib/auth-validation";

type RegistrationField = keyof RegistrationErrors;

function fieldMessage(field: RegistrationField, values: RegistrationValues) {
  switch (field) {
    case "fullName":
      return validateFullName(values.fullName);
    case "email":
      return validateRegistrationEmail(values.email);
    case "password":
      return validateRegistrationPassword(values.password);
    case "confirmPassword":
      return validateConfirmPassword(values.password, values.confirmPassword);
  }
}

export default function RegisterForm() {
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [touched, setTouched] = useState<Partial<Record<RegistrationField, boolean>>>({});

  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  const strength = useMemo(() => passwordStrength(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  function readValues(): RegistrationValues {
    const data = formRef.current ? new FormData(formRef.current) : null;
    return {
      fullName: String(data?.get("fullName") ?? ""),
      email: String(data?.get("email") ?? ""),
      password,
      confirmPassword,
    };
  }

  function revalidate(field: RegistrationField, values = readValues()) {
    setErrors((previous) => ({ ...previous, [field]: fieldMessage(field, values) }));
  }

  function handleBlur(field: RegistrationField) {
    setTouched((previous) => ({ ...previous, [field]: true }));
    revalidate(field);
  }

  function handlePasswordChange(value: string) {
    setPassword(value);
    if (touched.password) {
      setErrors((previous) => ({
        ...previous,
        password: validateRegistrationPassword(value),
      }));
    }
    if (touched.confirmPassword) {
      setErrors((previous) => ({
        ...previous,
        confirmPassword: validateConfirmPassword(value, confirmPassword),
      }));
    }
  }

  function handleConfirmPasswordChange(value: string) {
    setConfirmPassword(value);
    if (touched.confirmPassword) {
      setErrors((previous) => ({
        ...previous,
        confirmPassword: validateConfirmPassword(password, value),
      }));
    }
  }

  function goToSecurity() {
    const values = readValues();
    const nextErrors = validateRegistrationDetails(values);

    setTouched((previous) => ({ ...previous, fullName: true, email: true }));
    setErrors((previous) => ({
      ...previous,
      fullName: nextErrors.fullName,
      email: nextErrors.email,
    }));

    if (nextErrors.fullName || nextErrors.email) {
      (nextErrors.fullName ? nameRef : emailRef).current?.focus();
      return;
    }

    setStep(2);
  }

  function goBack() {
    setStep(1);
    requestAnimationFrame(() => nameRef.current?.focus());
  }

  useEffect(() => {
    if (step === 2) passwordRef.current?.focus();
  }, [step]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (step === 1) {
      event.preventDefault();
      goToSecurity();
      return;
    }

    if (submittingRef.current) {
      event.preventDefault();
      return;
    }

    const nextErrors = validateRegistration(readValues());

    if (
      nextErrors.fullName ||
      nextErrors.email ||
      nextErrors.password ||
      nextErrors.confirmPassword
    ) {
      event.preventDefault();
      setErrors(nextErrors);
      setTouched({
        fullName: true,
        email: true,
        password: true,
        confirmPassword: true,
      });

      if (nextErrors.fullName || nextErrors.email) {
        setStep(1);
        requestAnimationFrame(() =>
          (nextErrors.fullName ? nameRef : emailRef).current?.focus(),
        );
      } else {
        (nextErrors.password ? passwordRef : confirmRef).current?.focus();
      }
      return;
    }

    submittingRef.current = true;
    setLoading(true);
  }

  return (
    <>
      <form
        ref={formRef}
        action={registerAction}
        className="od-auth-form od-auth-form-register"
        onSubmit={handleSubmit}
        aria-busy={loading}
        noValidate
      >
        <div className="od-auth-steps" aria-hidden="true">
          <span className={`od-auth-step${step === 1 ? " is-active" : " is-done"}`}>
            <i>{step === 1 ? "1" : "✓"}</i>
            Details
          </span>
          <span className={`od-auth-steps-line${step === 2 ? " is-done" : ""}`} />
          <span className={`od-auth-step${step === 2 ? " is-active" : ""}`}>
            <i>2</i>
            Security
          </span>
        </div>
        <p className="od-visually-hidden" aria-live="polite">
          {step === 1 ? "Step 1 of 2: your details." : "Step 2 of 2: account security."}
        </p>

        <div className="od-auth-step-panel" hidden={step !== 1}>
          <div className="od-auth-field">
            <label className="od-auth-label" htmlFor="register-name">
              Full name
            </label>
            <div
              className="od-auth-control"
              data-state={
                errors.fullName ? "invalid" : touched.fullName ? "valid" : undefined
              }
            >
              <OdIcon name="users" size={16} />
              <input
                className="od-auth-input"
                ref={nameRef}
                id="register-name"
                name="fullName"
                type="text"
                autoComplete="name"
                placeholder="Your full name"
                minLength={2}
                maxLength={100}
                required
                disabled={loading}
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? "register-name-error" : undefined}
                onBlur={() => handleBlur("fullName")}
                onChange={() => touched.fullName && revalidate("fullName")}
              />
            </div>
            {errors.fullName && (
              <small className="od-auth-field-error" id="register-name-error" role="alert">
                {errors.fullName}
              </small>
            )}
          </div>

          <div className="od-auth-field">
            <label className="od-auth-label" htmlFor="register-email">
              Organization email
            </label>
            <div
              className="od-auth-control"
              data-state={errors.email ? "invalid" : touched.email ? "valid" : undefined}
            >
              <OdIcon name="mail" size={16} />
              <input
                className="od-auth-input"
                ref={emailRef}
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@organization.com"
                required
                disabled={loading}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "register-email-error" : undefined}
                onBlur={() => handleBlur("email")}
                onChange={() => touched.email && revalidate("email")}
              />
            </div>
            {errors.email && (
              <small className="od-auth-field-error" id="register-email-error" role="alert">
                {errors.email}
              </small>
            )}
          </div>

          <button className="od-auth-submit" type="submit" disabled={loading}>
            <span>Continue</span>
            <span className="od-auth-submit-arrow" aria-hidden="true">
              →
            </span>
          </button>
        </div>

        <div className="od-auth-step-panel" hidden={step !== 2}>
          <div className="od-auth-field">
            <label className="od-auth-label" htmlFor="register-password">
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
                ref={passwordRef}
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
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "register-password-error" : "register-strength"}
                onBlur={() => handleBlur("password")}
                onChange={(event) => handlePasswordChange(event.target.value)}
              />
              <button
                type="button"
                className="od-auth-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                disabled={loading}
              >
                <span className="od-auth-toggle-label" key={showPassword ? "hide" : "show"}>
                  {showPassword ? "Hide" : "Show"}
                </span>
              </button>
            </div>
            <div
              className="od-auth-strength"
              id="register-strength"
              data-score={password.length === 0 ? 0 : strength}
              aria-live="polite"
            >
              <div className="od-auth-strength-bar">
                <span style={{ width: `${(strength / 5) * 100}%` }} />
              </div>
              <small>
                {password.length === 0 ? "Use 12+ characters" : passwordStrengthLabels[strength]}
              </small>
            </div>
            {errors.password && (
              <small className="od-auth-field-error" id="register-password-error" role="alert">
                {errors.password}
              </small>
            )}
          </div>

          <div className="od-auth-field">
            <label className="od-auth-label" htmlFor="register-confirm">
              Confirm password
            </label>
            <div
              className="od-auth-control"
              data-state={
                errors.confirmPassword
                  ? "invalid"
                  : touched.confirmPassword && passwordsMatch
                    ? "valid"
                    : undefined
              }
            >
              <OdIcon name="lock" size={16} />
              <input
                className="od-auth-input"
                ref={confirmRef}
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
                aria-invalid={Boolean(errors.confirmPassword)}
                aria-describedby={
                  errors.confirmPassword ? "register-confirm-error" : undefined
                }
                onBlur={() => handleBlur("confirmPassword")}
                onChange={(event) => handleConfirmPasswordChange(event.target.value)}
              />
              <button
                type="button"
                className="od-auth-toggle"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                aria-pressed={showConfirmPassword}
                disabled={loading}
              >
                <span
                  className="od-auth-toggle-label"
                  key={showConfirmPassword ? "hide" : "show"}
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </span>
              </button>
            </div>
            {passwordsMatch && !errors.confirmPassword && (
              <small className="od-auth-match is-ok">Passwords match.</small>
            )}
            {errors.confirmPassword && (
              <small className="od-auth-field-error" id="register-confirm-error" role="alert">
                {errors.confirmPassword}
              </small>
            )}
          </div>

          <div className="od-auth-rule">
            <span className="od-auth-rule-icon">i</span>
            Your password must contain at least 12 characters.
          </div>

          <div className="od-auth-step-actions">
            <button
              className="od-auth-back"
              type="button"
              onClick={goBack}
              disabled={loading}
            >
              Back
            </button>
            <button
              className={`od-auth-submit od-auth-step-submit${loading ? " is-loading" : ""}`}
              type="submit"
              disabled={loading}
            >
              <span>{loading ? "Submitting request..." : "Submit request"}</span>
              <span className="od-auth-submit-arrow" aria-hidden="true">
                {loading ? <span className="od-auth-spinner" /> : "→"}
              </span>
            </button>
          </div>
        </div>

        <div className="od-auth-meta">
          <span>
            <i /> Secure registration
          </span>
          <span>Admin approval required</span>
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
