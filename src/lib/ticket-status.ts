export type ResolutionTimestamps = {
  resolvedAt: Date | null;
  closedAt: Date | null;
};

/**
 * Resolution timestamps are sticky: re-saving a resolved ticket keeps the
 * original resolution time, and moving back to an active status clears it.
 */
export function nextResolutionTimestamps(options: {
  status: string;
  previousStatus: string;
  previousResolvedAt: Date | null;
  now: Date;
}): ResolutionTimestamps {
  const { status, previousStatus, previousResolvedAt, now } = options;
  const wasResolved = previousStatus === "RESOLVED" || previousStatus === "CLOSED";
  const isResolved = status === "RESOLVED" || status === "CLOSED";

  return {
    resolvedAt: isResolved ? (wasResolved ? previousResolvedAt ?? now : now) : null,
    closedAt: null,
  };
}
