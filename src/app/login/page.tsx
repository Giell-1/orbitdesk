import { Suspense, ViewTransition } from "react";
import Link from "next/link";
import AuthLayout from "@/components/auth-layout";
import LoginForm from "@/components/login-form";
import OdIcon from "@/components/od-icon";

type Props = {
  searchParams: Promise<{ error?: string; reset?: string }>;
};

const errorMessages: Record<string, string> = {
  invalid: "The email or password is incorrect.",
  pending: "Your account is awaiting administrator approval.",
  rejected: "Your registration was not approved. Contact your administrator.",
  suspended: "Your account is currently suspended. Contact your administrator.",
  "admin-required": "This workspace is currently restricted to the administrator.",
  "rate-limit": "Too many sign-in attempts. Wait a few minutes and try again.",
};

export default function LoginPage({ searchParams }: Props) {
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
      <LoginPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginPageContent({ searchParams }: Props) {
  const params = await searchParams;
  const error = params.error ? errorMessages[params.error] : null;

  return (
    <ViewTransition enter="auth-switch" exit="auth-switch" default="none">
      <AuthLayout mode="login">
        <div className="od-auth-heading">
          <span className="od-auth-eyebrow">Welcome back</span>
          <h1>
            Sign in to <span>OrbitDesk</span>
          </h1>
          <p>Enter your credentials to access your workspace.</p>
        </div>

        {error && (
          <div className="od-auth-alert" role="alert">
            {error}
          </div>
        )}

        {params.reset === "1" && (
          <div className="od-auth-alert is-success" role="status">
            Your password was updated. Sign in with your new password.
          </div>
        )}

        <LoginForm />

        <div className="od-auth-divider">
          <span>New to OrbitDesk?</span>
        </div>

        <Link href="/register" className="od-auth-link" transitionTypes={["auth-switch"]}>
          <span>Request an account</span>
          <span className="od-auth-link-arrow" aria-hidden="true">
            →
          </span>
        </Link>

        <Link href="/request" className="od-auth-help">
          <span>Need IT help? Submit a ticket without signing in</span>
          <span aria-hidden="true">↗</span>
        </Link>

        <div className="od-auth-notice">
          <OdIcon name="lock" size={15} />
          <span>
            <strong>Controlled workspace access</strong>
            <small>Accounts require administrator approval.</small>
          </span>
        </div>

        <div className="od-auth-footer">
          <span>© OrbitDesk</span>
          <span>Protected workspace</span>
        </div>
      </AuthLayout>
    </ViewTransition>
  );
}
