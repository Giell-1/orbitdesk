"use client";

import { useEffect } from "react";
import { heartbeatSession } from "@/lib/presence-actions";

export default function PresenceHeartbeat() {
  useEffect(() => {
    void heartbeatSession();

    const timer = window.setInterval(() => {
      void heartbeatSession();
    }, 30_000);

    return () => window.clearInterval(timer);
  }, []);

  return null;
}
