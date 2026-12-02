"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: 24,
          background: "#0c1114",
          color: "#f8fafc",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <main style={{ maxWidth: 520, textAlign: "center" }}>
          <p style={{ color: "#0f9b0f", letterSpacing: ".16em", fontSize: 11 }}>
            ORBITDESK / SYSTEM NOTICE
          </p>
          <h1 style={{ fontSize: 32, margin: "10px 0" }}>The workspace stopped unexpectedly.</h1>
          <p style={{ color: "#a7b4b8", lineHeight: 1.7 }}>
            Reload the page to continue. If the problem persists, contact your
            system administrator.
          </p>
          {error.digest && (
            <p style={{ color: "#718096", fontSize: 12 }}>Reference: {error.digest}</p>
          )}
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 18,
              padding: "11px 18px",
              border: 0,
              borderRadius: 10,
              background: "#0f9b0f",
              color: "#04210f",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Reload workspace
          </button>
        </main>
      </body>
    </html>
  );
}
