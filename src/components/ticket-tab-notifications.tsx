"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { getTicketNotificationSummary } from "@/lib/ticket-notification-actions";

const STORAGE_KEY = "orbitdesk.ticket-notifications.last-seen";
const POLL_INTERVAL = 20_000;

function badgeTitle(count: number) {
  return count > 99 ? "99+" : String(count);
}

function applyTitle(count: number) {
  const base = document.title.replace(/^\(\d+\+?\)\s*/, "");
  document.title = count > 0 ? `(${badgeTitle(count)}) ${base}` : base;
}

function applyFavicon(count: number, original: { href: string } | null) {
  const link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');

  if (!link) return;

  if (original && !original.href) original.href = link.href;

  if (count <= 0) {
    if (original?.href) link.href = original.href;
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;

  const context = canvas.getContext("2d");
  if (!context) return;

  context.fillStyle = "#e11900";
  context.beginPath();
  context.arc(32, 32, 30, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#ffffff";
  context.font = "bold 34px Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(badgeTitle(count), 32, 34);

  link.href = canvas.toDataURL("image/png");
}

/**
 * Mirrors Facebook-style tab notifications: when new helpdesk tickets arrive
 * while the user is elsewhere in the app, the browser tab title and favicon
 * show a red count. Opening the helpdesk or admin dashboard marks them seen.
 */
export default function TicketTabNotifications() {
  const pathname = usePathname();
  const lastSeenRef = useRef<string>("");
  const originalIconRef = useRef<{ href: string } | null>(null);

  useEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
    originalIconRef.current = { href: icon?.href ?? "" };

    return () => {
      applyTitle(0);
      applyFavicon(0, originalIconRef.current);
    };
  }, []);

  useEffect(() => {
    const watchingHelpdesk = pathname === "/tickets" || pathname === "/";

    if (!lastSeenRef.current) {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      const initial = stored ?? new Date().toISOString();
      lastSeenRef.current = initial;
      if (!stored) window.localStorage.setItem(STORAGE_KEY, initial);
    }

    const markSeen = () => {
      const now = new Date().toISOString();
      lastSeenRef.current = now;
      window.localStorage.setItem(STORAGE_KEY, now);
      applyTitle(0);
      applyFavicon(0, originalIconRef.current);
    };

    // Viewing the helpdesk is an acknowledgement, but a backgrounded app tab
    // should still collect tickets the user has not looked at yet.
    if (watchingHelpdesk && !document.hidden) {
      markSeen();
    }

    let cancelled = false;

    const poll = async () => {
      if (watchingHelpdesk && !document.hidden) {
        markSeen();
        return;
      }

      try {
        const summary = await getTicketNotificationSummary(
          lastSeenRef.current
        );

        if (cancelled) return;

        const count = summary.authorized ? summary.count : 0;
        applyTitle(count);
        applyFavicon(count, originalIconRef.current);
      } catch {
        // Polling is best-effort; leave the current badge untouched.
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), POLL_INTERVAL);

    const onVisibilityChange = () => {
      if (!document.hidden && watchingHelpdesk) {
        markSeen();
      } else {
        void poll();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      applyTitle(0);
      applyFavicon(0, originalIconRef.current);
    };
  }, [pathname]);

  return null;
}
