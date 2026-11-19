import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import AuthWireframe from "@/components/auth-wireframe";
import ThemeToggle from "@/components/theme-toggle";
import LoginForm from "@/components/login-form";

type Props = {
  searchParams: Promise<{ error?: string; reset?: string }>;
};

const errorMessages: Record<string, string> = {
  invalid: "The email or password is incorrect.",
  pending: "Your account is awaiting administrator approval.",
  rejected: "Your registration was not approved. Contact your administrator.",
  suspended: "Your account is currently suspended. Contact your administrator.",
  "admin-required": "This workspace is currently restricted to the administrator.",
};

export default function LoginPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <main className="auth-shell auth-shell-v2">
          <section className="auth-card auth-card-v2">
            Loading OrbitDesk...
          </section>
        </main>
      }
    >
      <LoginPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginPageContent({ searchParams }: Props) {
  const params = await searchParams;
  const error = params.error ? errorMessages[params.error] : null;

  return (
    <main className="auth-shell auth-shell-v2">
      <div className="auth-background-grid" />
      <div className="auth-background-glow auth-glow-one" />
      <div className="auth-background-glow auth-glow-two" />

      <div className="auth-experience">
        <aside className="auth-showcase">
        <AuthWireframe />
          <div className="auth-showcase-top">
            <span className="auth-system-label">
              <i /> ORBITDESK / WORKSPACE
            </span>
            <span className="auth-version-label">VERSION 0.1.0</span>
          </div>

          <div className="auth-logo-stage">
            <div className="auth-logo-aura" />
            <div className="auth-logo-orbit auth-logo-orbit-one" />
            <div className="auth-logo-orbit auth-logo-orbit-two" />
            <div className="auth-logo-orbit auth-logo-orbit-three" />

            <div className="auth-logo-platform">
              <div className="auth-platform-top" />
              <Image
                src="/orbitdesk-logo.png"
                alt="OrbitDesk official logo"
                width={845}
                height={520}
                priority
                className="auth-showcase-logo"
              />
            </div>

            <Link href="/request" className="auth-floating-card auth-floating-card-one">
              <span className="auth-floating-icon">⌘</span>
              <span><strong>HELPDESK</strong><small>Support operations</small></span>
              <i className="auth-floating-status" />
            </Link>

            <Link href="/assets" className="auth-floating-card auth-floating-card-two">
              <span className="auth-floating-icon">▦</span>
              <span><strong>ASSETS</strong><small>Inventory control</small></span>
              <i className="auth-floating-status" />
            </Link>

            <div className="auth-stage-caption">
              <span /> YOUR DIGITAL WORKSPACE
            </div>
          </div>

          <div className="auth-showcase-copy">
            <div className="auth-showcase-eyebrow">ONE CONNECTED WORKSPACE</div>
            <h2>
              Everything in
              <br />
              <span>one orbit.</span>
            </h2>
            <p>
              Manage support requests, equipment, and IT operations
              from one organized command center.
            </p>
          </div>

          <div className="auth-showcase-footer">
            <span>BUILT FOR SMARTER IT OPERATIONS</span>
            <span className="auth-footer-indicator"><i /> SYSTEM READY</span>
          </div>
        </aside>

        <section className="auth-card auth-card-v2">
          <div className="auth-card-top">
            <div className="auth-mini-brand">
              <span className="auth-mini-mark">O</span>
              <span>Orbit<strong>Desk</strong></span>
            </div>
            <span className="auth-secure-badge"><i /> SECURE ACCESS</span>
            <ThemeToggle className="auth-theme-toggle" />
          </div>

          <div className="auth-heading auth-heading-v2">
            <div className="auth-form-eyebrow">WELCOME BACK</div>
            <h1>Sign in<span>.</span></h1>
            <p>Enter your credentials to access your workspace.</p>
          </div>

          {error && <div className="auth-alert auth-error">{error}</div>}

          {params.reset === "1" && (
            <div className="auth-alert auth-success">
              Your password was updated. Sign in with your new password.
            </div>
          )}

          <Link href="/request" className="auth-public-request">
            <span>Need IT help? Submit a ticket without signing in</span>
            <span className="auth-link-arrow">↗</span>
          </Link>

          <LoginForm />

          <div className="auth-forgot-row">
            <Link href="/forgot-password" className="auth-forgot-link">
              Forgot your password?
            </Link>
          </div>

          <div className="auth-divider">
            <span>NEW TO ORBITDESK?</span>
          </div>

          <Link href="/register" className="auth-secondary auth-secondary-v2">
            <span>Request an account</span>
            <span className="auth-link-arrow">↗</span>
          </Link>

          <div className="auth-approval-hint">
            <span className="auth-hint-icon">◇</span>
            <span>
              <strong>Controlled workspace access</strong>
              <small>Accounts require administrator approval.</small>
            </span>
          </div>

          <div className="auth-footer auth-footer-v2">
            <span>© ORBITDESK</span>
            <span>PROTECTED WORKSPACE</span>
          </div>
        </section>
      </div>
    </main>
  );
}
