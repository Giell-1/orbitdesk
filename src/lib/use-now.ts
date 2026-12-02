"use client";

import { useEffect, useState } from "react";

/**
 * Returns the current timestamp only after the client has mounted. Keeping the
 * initial value null makes the server and first client render identical, which
 * avoids hydration mismatches for relative-time labels.
 */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);

  return now;
}
