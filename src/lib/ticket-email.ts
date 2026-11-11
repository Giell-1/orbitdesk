import "server-only";

import { prisma } from "./prisma";

type TicketEmailData = {
  ticketNumber: string;
  requesterName: string;
  requesterEmail: string | null;
  description: string;
  branch: string | null;
  departmentName: string | null;
  submittedAt: Date;
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function appBaseUrl() {
  return (
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.APP_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

async function sendEmail(payload: {
  to: string[];
  subject: string;
  html: string;
  replyTo?: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from =
    process.env.TICKET_EMAIL_FROM ?? "OrbitDesk <onboarding@resend.dev>";

  if (!apiKey || payload.to.length === 0) return;

  await fetch("https://api.resend.com/emails", {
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
}

function detailRow(label: string, value: string) {
  return `<tr><td style="padding:6px 12px 6px 0;color:#66756d;font-size:13px;">${label}</td><td style="padding:6px 0;color:#12211a;font-size:13px;font-weight:600;">${value}</td></tr>`;
}

/**
 * Emails the helpdesk team about a new ticket and acknowledges the requester.
 * Delivery is best-effort: a missing API key or provider error must never
 * prevent the ticket itself from being recorded.
 */
export async function sendNewTicketNotifications(ticket: TicketEmailData) {
  if (!process.env.RESEND_API_KEY) return;

  const [staff, baseUrl] = await Promise.all([
    prisma.user.findMany({
      where: {
        accountStatus: "APPROVED",
        helpdeskRole: { not: null },
        email: { not: "" },
      },
      select: { email: true },
    }),
    Promise.resolve(appBaseUrl()),
  ]);

  const staffEmails = [...new Set(staff.map(user => user.email))];
  const ticketNumber = escapeHtml(ticket.ticketNumber);
  const requester = escapeHtml(ticket.requesterName);
  const description = escapeHtml(ticket.description).replace(/\n/g, "<br />");
  const branch = escapeHtml(ticket.branch ?? "—");
  const department = escapeHtml(ticket.departmentName ?? "—");
  const submitted = escapeHtml(ticket.submittedAt.toLocaleString());

  const jobs: Promise<void>[] = [];

  if (staffEmails.length > 0) {
    jobs.push(
      sendEmail({
        to: staffEmails,
        replyTo: ticket.requesterEmail ?? undefined,
        subject: `[OrbitDesk] New ticket ${ticket.ticketNumber} — ${ticket.branch ?? "Support request"}`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;">
            <p style="margin:0 0 4px;color:#66756d;font-size:11px;letter-spacing:.14em;">ORBITDESK / NEW SUPPORT REQUEST</p>
            <h1 style="margin:0 0 18px;color:#12211a;font-size:22px;">Ticket ${ticketNumber}</h1>
            <table style="border-collapse:collapse;margin-bottom:18px;">
              ${detailRow("Requester", requester)}
              ${detailRow("Branch", branch)}
              ${detailRow("Department", department)}
              ${detailRow("Submitted", submitted)}
            </table>
            <div style="border-left:3px solid #4ade80;padding:4px 0 4px 14px;color:#22342b;font-size:14px;line-height:1.7;">${description}</div>
            <p style="margin:22px 0 0;">
              <a href="${baseUrl}/tickets" style="display:inline-block;background:#12211a;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:6px;font-size:13px;">Open the helpdesk queue</a>
            </p>
          </div>
        `,
      })
    );
  }

  if (ticket.requesterEmail) {
    jobs.push(
      sendEmail({
        to: [ticket.requesterEmail],
        subject: `[OrbitDesk] We received your request (${ticket.ticketNumber})`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;">
            <p style="margin:0 0 4px;color:#66756d;font-size:11px;letter-spacing:.14em;">ORBITDESK / SUPPORT REQUEST</p>
            <h1 style="margin:0 0 16px;color:#12211a;font-size:22px;">We received your request</h1>
            <p style="color:#22342b;font-size:14px;line-height:1.7;">Hi ${requester}, your support request has been recorded. Keep your reference number for follow-ups.</p>
            <p style="background:#f1f7f3;border-radius:8px;padding:14px 16px;color:#12211a;font-size:18px;font-weight:700;letter-spacing:.04em;">${ticketNumber}</p>
            <p style="color:#22342b;font-size:14px;line-height:1.7;">You can check the status any time using your reference number and this email address.</p>
            <p style="margin:22px 0 0;">
              <a href="${baseUrl}/track" style="display:inline-block;background:#12211a;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:6px;font-size:13px;">Track this ticket</a>
            </p>
          </div>
        `,
      })
    );
  }

  await Promise.allSettled(jobs);
}
