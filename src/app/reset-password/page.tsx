import { Suspense } from "react";
import Link from "next/link";
import AuthWireframe from "@/components/auth-wireframe";
import ThemeToggle from "@/components/theme-toggle";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";
import { resetPasswordAction } from "@/lib/account-actions";

export const metadata = {
  title: "OrbitDesk | Choose a New Password",
};

type Props = {
  searchParams: Promise<{ token?: string; error?: string }>;
};

const errorMessages: Record<string, string> = {
  invalid: "Enter a new password with at least 12 characters.",
  mismatch: "Your passwords do not match.",
  expired:
    "That reset link is invalid or has expired. Request a new one to continue.",
  failed: "The password could not be updated. Please try again.",
  "rate-limit": "Too many reset attempts. Wait a few minutes and try again.",
};

export default function ResetPasswordPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <main className="workspace-landing">
          <section className="workspace-panel">
            Loading password reset...
          </section>
        </main>
      }
    >
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetPasswordContent({ searchParams }: Props) {
  const params = await searchParams;
  const token = params.token?.trim() ?? "";
  const error = params.error ? errorMessages[params.error] : null;

  return (
    <main className="workspace-landing">
      <AuthWireframe className="workspace-wireframe" />
      <div className="workspace-ambient" />

      <section className="workspace-panel">
        <header className="workspace-header">
          <Link href="/login" className="workspace-brand">
            <span className="workspace-brand-mark"><OrbitLogoMark /></span>
            <span>
              Orbit<strong>Desk</strong>
            </span>
          </Link>

          <div className="public-track-nav">
            <ThemeToggle className="public-theme-toggle" />
            <Link href="/login" className="workspace-logout">
              Back to sign in
            </Link>
          </div>
        </header>

        <div className="workspace-content">
          <div className="workspace-eyebrow">
            <span /> ACCOUNT RECOVERY
          </div>

          <h1>
            Choose a new <span>password.</span>
          </h1>

          <p className="workspace-description">
            Use at least 12 characters. All other sessions will be signed out
            once the password changes.
          </p>

          {error && <div className="auth-alert auth-error">{error}</div>}

          {!token ? (
            <div className="recovery-panel">
              <p className="workspace-description">
                This page needs a valid reset link.
              </p>
              <Link href="/forgot-password" className="primary-button">
                Request a new link
              </Link>
            </div>
          ) : (
            <form action={resetPasswordAction} className="recovery-form">
              <input type="hidden" name="token" value={token} />

              <div className="um-field">
                <label htmlFor="reset-password">New password</label>
                <input
                  id="reset-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="At least 12 characters"
                  required
                  minLength={12}
                  maxLength={72}
                />
              </div>

              <div className="um-field">
                <label htmlFor="reset-confirm">Confirm new password</label>
                <input
                  id="reset-confirm"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Enter the password again"
                  required
                  minLength={12}
                  maxLength={72}
                />
              </div>

              <button type="submit" className="primary-button">
                Update password
              </button>
            </form>
          )}

          <p className="workspace-notice">
            Reset links are single-use and expire 60 minutes after they are
            requested.
          </p>
        </div>

        <footer className="workspace-footer">
          <span>© ORBITDESK</span>
          <span>ACCOUNT SECURITY</span>
        </footer>
      </section>
    </main>
  );
}
