"use client";

import { useEffect } from "react";
import { heartbeatSession } from "@/lib/presence-actions";

export default function PresenceHeartbeat() {
  useEffect(() => {
    const beat = () => {
      if (!document.hidden) void heartbeatSession();
    };

    beat();
    const timer = window.setInterval(beat, 30_000);
    document.addEventListener("visibilitychange", beat);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", beat);
    };
  }, []);

  return null;
}
