import "server-only";

export function appBaseUrl() {
  const explicit =
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.APP_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null);

  if (!explicit && process.env.NODE_ENV === "production") {
    console.warn(
      "ORBITDESK_APP_URL_MISSING: set NEXT_PUBLIC_APP_URL so email links point at the public site."
    );
  }

  return (explicit ?? "http://localhost:3000").replace(/\/$/, "");
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sends one transactional email through Resend. Delivery is best-effort:
 * callers decide what to do when it returns false (missing key or failure).
 */
export async function sendEmail(payload: {
  to: string[];
  subject: string;
  html: string;
  replyTo?: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from =
    process.env.TICKET_EMAIL_FROM ?? "OrbitDesk <onboarding@resend.dev>";

  if (!apiKey || payload.to.length === 0) return false;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        ...(payload.replyTo ? { reply_to: payload.replyTo } : {}),
      }),
    });

    return response.ok;
  } catch {
    return false;
  }
}
