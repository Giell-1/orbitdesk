import Link from "next/link";
import AuthWireframe from "@/components/auth-wireframe";
import ThemeToggle from "@/components/theme-toggle";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";
import PublicTrackForm from "@/components/public-track-form";

export const metadata = {
  title: "OrbitDesk | Track Your Ticket",
};

export default function TrackTicketPage() {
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
            <Link href="/request" className="workspace-logout">
              Submit a request
            </Link>
            <Link href="/login" className="workspace-logout">
              Staff sign in
            </Link>
          </div>
        </header>

        <div className="workspace-content">
          <div className="workspace-eyebrow">
            <span /> HELPDESK / TICKET TRACKING
          </div>

          <h1>
            Check your <span>ticket status.</span>
          </h1>

          <p className="workspace-description">
            Enter the reference number from your receipt and the same email
            address you used on the request. No account needed.
          </p>

          <PublicTrackForm />

          <p className="workspace-notice">
            For privacy, tracking requires both the reference number and the
            requester email.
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
