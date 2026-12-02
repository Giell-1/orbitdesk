"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  getNotificationCenter,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationCenterData,
} from "@/lib/notification-actions";

const POLL_INTERVAL = 30_000;

function relativeTime(value: string) {
  const date = new Date(value);
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60_000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return date.toLocaleDateString();
}

export default function NotificationCenter() {
  const [data, setData] = useState<NotificationCenterData | null>(null);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setData(await getNotificationCenter());
    } catch {
      // Polling is best-effort; keep the last known state.
    }
  }, []);

  useEffect(() => {
    // Deferred so the first fetch never becomes a synchronous effect setState.
    const initial = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, POLL_INTERVAL);
    const onFocus = () => void load();

    window.addEventListener("focus", onFocus);

    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  // The admin shell renders its own bell in the top bar; it asks the single
  // notification center to open instead of mounting a second poller.
  useEffect(() => {
    const openCenter = () => {
      setOpen(true);
      void load();
    };
    window.addEventListener("orbitdesk:open-notifications", openCenter);
    return () =>
      window.removeEventListener("orbitdesk:open-notifications", openCenter);
  }, [load]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!data?.authorized) return null;

  const { unread, items } = data;

  function markRead(id: string) {
    setData(current => {
      if (!current) return current;

      const target = current.items.find(item => item.id === id);
      const wasUnread = Boolean(target && !target.readAt);

      return {
        ...current,
        unread: wasUnread ? Math.max(0, current.unread - 1) : current.unread,
        items: current.items.map(item =>
          item.id === id && !item.readAt
            ? { ...item, readAt: new Date().toISOString() }
            : item
        ),
      };
    });

    if (data?.items.some(item => item.id === id && !item.readAt)) {
      void markNotificationRead(id);
    }
  }

  function markAllRead() {
    setData(current =>
      current
        ? {
            ...current,
            unread: 0,
            items: current.items.map(item => ({
              ...item,
              readAt: item.readAt ?? new Date().toISOString(),
            })),
          }
        : current
    );
    void markAllNotificationsRead();
  }

  return (
    <div className="od-notify-root" ref={rootRef}>
      {open && (
        <section
          className="od-notify-panel"
          aria-label="Notifications"
          role="dialog"
        >
          <header className="od-notify-head">
            <div>
              <strong>Notifications</strong>
              <small>
                {unread > 0 ? `${unread} unread` : "You are all caught up"}
              </small>
            </div>
            {unread > 0 && (
              <button type="button" onClick={markAllRead}>
                Mark all read
              </button>
            )}
          </header>

          {items.length === 0 ? (
            <div className="od-notify-empty">
              <span>◇</span>
              <p>No notifications yet.</p>
            </div>
          ) : (
            <ul className="od-notify-list">
              {items.map(item => {
                const unreadItem = !item.readAt;
                const content = (
                  <>
                    <span
                      className={`od-notify-dot${unreadItem ? " is-unread" : ""}`}
                    />
                    <span className="od-notify-copy">
                      <strong>{item.title}</strong>
                      <small>{item.message}</small>
                      <time>{relativeTime(item.createdAt)}</time>
                    </span>
                  </>
                );

                return (
                  <li key={item.id}>
                    {item.href ? (
                      <Link
                        href={item.href}
                        className={`od-notify-item${
                          unreadItem ? " is-unread" : ""
                        }`}
                        onClick={() => {
                          markRead(item.id);
                          setOpen(false);
                        }}
                      >
                        {content}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className={`od-notify-item${
                          unreadItem ? " is-unread" : ""
                        }`}
                        onClick={() => markRead(item.id)}
                      >
                        {content}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <button
        type="button"
        className={`od-notify-bell${open ? " is-open" : ""}`}
        aria-label={
          unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
        }
        aria-expanded={open}
        onClick={() => {
          setOpen(value => !value);
          if (!open) void load();
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 3a6 6 0 0 0-6 6v3.2l-1.4 2.6a1 1 0 0 0 .9 1.5h13a1 1 0 0 0 .9-1.5L18 12.2V9a6 6 0 0 0-6-6Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 19a2.5 2.5 0 0 0 5 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        {unread > 0 && (
          <span className="od-notify-count">{unread > 99 ? "99+" : unread}</span>
        )}
      </button>
    </div>
  );
}
