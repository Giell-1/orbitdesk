import { Suspense } from "react";
import Link from "next/link";
import AuthWireframe from "@/components/auth-wireframe";
import ThemeToggle from "@/components/theme-toggle";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";
import { requestPasswordResetAction } from "@/lib/account-actions";

export const metadata = {
  title: "OrbitDesk | Reset Your Password",
};

type Props = {
  searchParams: Promise<{ error?: string; success?: string; dev?: string }>;
};

export default function ForgotPasswordPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <main className="workspace-landing">
          <section className="workspace-panel">
            Loading account recovery...
          </section>
        </main>
      }
    >
      <ForgotPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ForgotPasswordContent({ searchParams }: Props) {
  const params = await searchParams;
  const devResetUrl =
    process.env.NODE_ENV !== "production" && params.dev ? params.dev : null;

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
            Reset your <span>password.</span>
          </h1>

          <p className="workspace-description">
            Enter the email address on your OrbitDesk account. If it matches a
            registered user, we will send a single-use reset link that expires
            in 60 minutes.
          </p>

          {params.error === "invalid" && (
            <div className="auth-alert auth-error">
              Enter a valid email address.
            </div>
          )}

          {params.error === "rate-limit" && (
            <div className="auth-alert auth-error" role="alert">
              Too many reset requests. Wait a few minutes and try again.
            </div>
          )}

          {params.success === "1" ? (
            <div className="recovery-panel">
              <div className="hd-alert hd-alert-success">
                <span>✓</span>
                <span>
                  <strong>Check your inbox</strong>
                  <small>
                    If that email is registered, a reset link is on its way.
                  </small>
                </span>
              </div>

              {devResetUrl && (
                <div className="recovery-dev-link">
                  <strong>Development mode</strong>
                  <p>
                    Email delivery is not configured, so the reset link is shown
                    here instead.
                  </p>
                  <a href={devResetUrl}>Continue to reset password →</a>
                </div>
              )}
            </div>
          ) : (
            <form action={requestPasswordResetAction} className="recovery-form">
              <div className="um-field">
                <label htmlFor="forgot-email">Email address</label>
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@organization.com"
                  required
                  maxLength={190}
                />
              </div>

              <button type="submit" className="primary-button">
                Send reset link
              </button>
            </form>
          )}

          <p className="workspace-notice">
            Still can&apos;t sign in? Contact your system administrator.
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
