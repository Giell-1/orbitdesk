"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("ORBITDESK_PAGE_ERROR", error);
  }, [error]);

  return (
    <main className="app-root workspace-landing">
      <section className="workspace-panel">
        <div className="workspace-content">
          <div className="workspace-eyebrow"><span /> SYSTEM NOTICE</div>
          <h1>Something went <span>off orbit.</span></h1>
          <p className="workspace-description">
            The page could not finish loading. Your data is safe. Try again, or
            return to your workspace.
          </p>
          {error.digest && (
            <p className="workspace-notice">Reference: {error.digest}</p>
          )}
          <div className="hd-heading-actions" style={{ marginTop: 22 }}>
            <button type="button" className="primary-button" onClick={reset}>
              Try again
            </button>
            <Link href="/workspace" className="secondary-button">
              Back to workspace
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
