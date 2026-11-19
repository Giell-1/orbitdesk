import type { NextRequest } from "next/server";
import { runSlaAlerts } from "@/lib/sla-alerts";

function unauthorized() {
  return Response.json({ error: "Unauthorized." }, { status: 401 });
}

function authorize(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const header = request.headers.get("authorization");
  return header === `Bearer ${secret}`;
}

/**
 * Scheduled entry point for SLA breach alerts. Configure `CRON_SECRET` and
 * call this route from a scheduler, for example:
 *
 *   curl -H "Authorization: Bearer $CRON_SECRET" \
 *     https://orbitdesk.example.com/api/cron/sla-alerts
 *
 * Vercel Cron sends the same bearer header when `CRON_SECRET` is set.
 */
export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return Response.json(
      { error: "CRON_SECRET is not configured." },
      { status: 503 }
    );
  }

  if (!authorize(request)) {
    return unauthorized();
  }

  try {
    const result = await runSlaAlerts();
    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("SLA_ALERT_RUN_FAILURE", error);
    return Response.json(
      { error: "The SLA alert scan failed." },
      { status: 500 }
    );
  }
}

export const POST = GET;
