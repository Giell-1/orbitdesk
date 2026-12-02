import { Suspense, ViewTransition } from "react";
import Link from "next/link";
import AuthLayout from "@/components/auth-layout";
import RegisterForm from "@/components/register-form";

type Props = {
  searchParams: Promise<{ error?: string; success?: string }>;
};

export default function RegisterPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <main className="od-auth-shell">
          <div className="od-auth-loading">
            <i />
            Loading OrbitDesk...
          </div>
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
    "rate-limit": "Too many registration attempts. Wait a few minutes and try again.",
  };

  return (
    <ViewTransition enter="auth-switch" exit="auth-switch" default="none">
      <AuthLayout
        mode="register"
        overlay={
          params.success === "1" ? (
            <div className="od-auth-modal-backdrop">
              <section
                className="od-auth-success"
                role="dialog"
                aria-modal="true"
                aria-labelledby="registration-success-title"
                tabIndex={-1}
              >
                <div className="od-auth-success-icon" aria-hidden="true">
                  ✓
                </div>

                <span className="od-auth-eyebrow">Account request received</span>

                <h2 id="registration-success-title">Registration successful</h2>

                <p>
                  Your account has been submitted successfully. It is now waiting for
                  administrator approval.
                </p>

                <div className="od-auth-success-status">
                  <i />
                  Pending administrator approval
                </div>

                <Link href="/login" className="od-auth-submit od-auth-success-action">
                  <span>Continue to sign in</span>
                  <span className="od-auth-submit-arrow" aria-hidden="true">
                    →
                  </span>
                </Link>

                <div className="od-auth-success-foot">
                  Thank you for joining OrbitDesk.
                </div>
              </section>
            </div>
          ) : null
        }
      >
        <div className="od-auth-heading od-auth-heading-split">
          <div>
            <span className="od-auth-eyebrow">Get started</span>
            <h1>
              Request your <span>workspace.</span>
            </h1>
            <p>Create your account for administrator approval.</p>
          </div>

          <Link href="/login" className="od-auth-inline-link" transitionTypes={["auth-switch"]}>
            Sign in
          </Link>
        </div>

        {params.error && (
          <div className="od-auth-alert" role="alert">
            {errors[params.error] || "Something went wrong."}
          </div>
        )}

        <RegisterForm />

        <div className="od-auth-footer">
          <span>© OrbitDesk</span>
          <span>Secure registration</span>
          <span>Pending approval</span>
        </div>
      </AuthLayout>
    </ViewTransition>
  );
}
