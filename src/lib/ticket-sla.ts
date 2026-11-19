const HOUR_MS = 60 * 60 * 1000;

/** Start of the window used to find tickets older than the SLA. */
export function slaCutoff(hours: number, now: number = Date.now()) {
  return new Date(now - hours * HOUR_MS);
}

/** True when an unresolved ticket has been open longer than the SLA window. */
export function isPastSla(
  ticket: { createdAt: Date | string; status: string },
  slaHours: number,
  now: number = Date.now()
) {
  if (ticket.status === "RESOLVED" || ticket.status === "CLOSED") return false;
  return now - new Date(ticket.createdAt).getTime() > slaHours * HOUR_MS;
}
