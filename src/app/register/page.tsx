import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import AuthWireframe from "@/components/auth-wireframe";
import ThemeToggle from "@/components/theme-toggle";
import RegisterForm from "@/components/register-form";

type Props = {
  searchParams: Promise<{ error?: string; success?: string }>;
};

export default function RegisterPage({ searchParams }: Props) {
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
      <RegisterPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function RegisterPageContent({ searchParams }: Props) {
  const params = await searchParams;

  const errors: Record<string, string> = {
    "password-mismatch": "Your passwords do not match.",
    invalid: "Please check your information and password.",
    registration: "Registration failed. The email may already be registered.",
  };

  return (
    <main className="auth-shell auth-shell-v2">
      <div className="auth-background-grid" />
      <div className="auth-background-glow auth-glow-one" />
      <div className="auth-background-glow auth-glow-two" />

      <div className="auth-experience auth-experience-register">
        <aside className="auth-showcase">
        <AuthWireframe />
          <div className="auth-showcase-top">
            <span className="auth-system-label">
              <i /> ORBITDESK / WORKSPACE
            </span>
            <span className="auth-version-label">NEW ACCOUNT</span>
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

            <div className="auth-floating-card auth-floating-card-one">
              <span className="auth-floating-icon">✦</span>
              <span><strong>YOUR ACCOUNT</strong><small>One workspace</small></span>
              <i className="auth-floating-status" />
            </div>

            <div className="auth-floating-card auth-floating-card-two">
              <span className="auth-floating-icon">◇</span>
              <span><strong>ACCESS CONTROL</strong><small>Admin approved</small></span>
              <i className="auth-floating-status" />
            </div>

            <div className="auth-stage-caption">
              <span /> JOIN THE WORKSPACE
            </div>
          </div>

          <div className="auth-showcase-copy">
            <div className="auth-showcase-eyebrow">GET CONNECTED</div>
            <h2>
              Your work.
              <br />
              <span>One command center.</span>
            </h2>
            <p>
              Request access to a centralized workspace for IT support,
              equipment management, and daily operations.
            </p>
          </div>

          <div className="auth-showcase-footer">
            <span>BUILT FOR SMARTER IT OPERATIONS</span>
            <span className="auth-footer-indicator"><i /> ACCESS CONTROLLED</span>
          </div>
        </aside>

        <section className="auth-card auth-card-v2 auth-card-register">
          <div className="auth-card-top">
            <div className="auth-mini-brand">
              <span className="auth-mini-mark">O</span>
              <span>Orbit<strong>Desk</strong></span>
            </div>
            <span className="auth-secure-badge"><i /> NEW ACCOUNT</span>
            <ThemeToggle className="auth-theme-toggle" />
          </div>

          <div className="auth-heading auth-heading-v2">
            <div className="auth-form-eyebrow">JOIN YOUR WORKSPACE</div>
            <h1>Request access<span>.</span></h1>
            <p>Create your account for administrator approval.</p>
          </div>

          {params.error && (
            <div className="auth-alert auth-error">
              {errors[params.error] || "Something went wrong."}
            </div>
          )}

          <RegisterForm />

          <div className="auth-approval-hint">
            <span className="auth-hint-icon">◇</span>
            <span>
              <strong>Approval required</strong>
              <small>Your account will remain pending until approved by an administrator.</small>
            </span>
          </div>

          <div className="auth-divider">
            <span>ALREADY REGISTERED?</span>
          </div>

          <Link href="/login" className="auth-secondary auth-secondary-v2">
            <span>Return to sign in</span>
            <span className="auth-link-arrow">↗</span>
          </Link>

          <div className="auth-footer auth-footer-v2">
            <span>© ORBITDESK</span>
            <span>SECURE REGISTRATION</span>
          </div>
        </section>
      </div>

      {params.success === "1" && (
        <div className="auth-modal-backdrop auth-success-backdrop">
          <section
            className="registration-success-modal auth-success-modal-v2"
            role="dialog"
            aria-modal="true"
            aria-labelledby="registration-success-title"
          >
            <div className="auth-success-orbit">
              <div className="success-icon">✓</div>
            </div>

            <div className="eyebrow">ACCOUNT REQUEST RECEIVED</div>

            <h2 id="registration-success-title">
              Registration successful!
            </h2>

            <p>
              Your account has been submitted successfully.
              It is now waiting for administrator approval.
            </p>

            <div className="auth-success-status">
              <span /> PENDING ADMINISTRATOR APPROVAL
            </div>

            <Link href="/login" className="auth-submit auth-submit-v2 success-continue">
              <span>Continue to login</span>
              <span className="auth-submit-arrow">→</span>
            </Link>

            <div className="auth-footer">
              Thank you for joining OrbitDesk.
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
