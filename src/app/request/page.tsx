import { Suspense } from "react";
import Link from "next/link";
import { getPublicTicketOptions } from "@/lib/public-ticket-actions";
import AuthWireframe from "@/components/auth-wireframe";
import ThemeToggle from "@/components/theme-toggle";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";
import PublicTicketForm from "@/components/public-ticket-form";

export const metadata = {
  title: "OrbitDesk | Submit a Support Ticket",
};

export default function PublicRequestPage() {
  return (
    <Suspense
      fallback={
        <main className="workspace-landing">
          <AuthWireframe className="workspace-wireframe" />
          <section className="workspace-panel">
            Loading the support request form...
          </section>
        </main>
      }
    >
      <PublicRequestContent />
    </Suspense>
  );
}

async function PublicRequestContent() {
  const { departments, branches } = await getPublicTicketOptions();

  return (
    <main className="workspace-landing">
      <AuthWireframe className="workspace-wireframe" />
      <div className="workspace-ambient" />

      <section className="workspace-panel">
        <header className="workspace-header">
          <Link href="/request" className="workspace-brand">
            <span className="workspace-brand-mark"><OrbitLogoMark /></span>
            <span>
              Orbit<strong>Desk</strong>
            </span>
          </Link>

          <div className="public-track-nav">
            <ThemeToggle className="public-theme-toggle" />
            <Link href="/track" className="workspace-logout">
              Track a ticket
            </Link>
            <Link href="/login" className="workspace-logout">
              Staff sign in
            </Link>
          </div>
        </header>

        <div className="workspace-content">
          <div className="workspace-eyebrow">
            <span /> HELPDESK / SUPPORT REQUEST
          </div>

          <h1>
            Need IT help? <span>Submit a ticket.</span>
          </h1>

          <p className="workspace-description">
            No account is required. Tell us about the issue and the ICT team
            will review, assign and update your request. Keep the reference
            number shown after submission.
          </p>

          <PublicTicketForm departments={departments} branches={branches} />

          <p className="workspace-notice">
            Your request is recorded with the exact date and time it was
            submitted.
          </p>
        </div>

        <footer className="workspace-footer">
          <span>© ORBITDESK</span>
          <span>ICT SUPPORT</span>
        </footer>
      </section>
    </main>
  );
}
