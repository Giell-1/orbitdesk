import Link from "next/link";

export default function NotFound() {
  return (
    <main className="app-root workspace-landing">
      <section className="workspace-panel">
        <div className="workspace-content">
          <div className="workspace-eyebrow"><span /> ERROR 404</div>
          <h1>Page not <span>found.</span></h1>
          <p className="workspace-description">
            That address does not exist, or you no longer have access to it.
          </p>
          <div className="hd-heading-actions" style={{ marginTop: 22 }}>
            <Link href="/workspace" className="primary-button">
              Go to workspace
            </Link>
            <Link href="/login" className="secondary-button">
              Sign in
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
