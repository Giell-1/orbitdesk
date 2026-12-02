"use client";

import { useEffect } from "react";

const BACKDROP_SELECTOR =
  ".inventory-modal-backdrop, .um-overlay, .modal-backdrop";

// Must match the od-dialog-out / od-backdrop-out durations in redesign.css.
const EXIT_MS = 190;
const EXIT_BUFFER_MS = 60;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Dialogs in OrbitDesk are unmounted the instant their state flips, which
 * leaves no element to animate out. This coordinator watches for a dialog
 * backdrop leaving the DOM, re-attaches an inert snapshot of it inside a
 * shell-scoped wrapper for one short exit animation, then removes it. React
 * and all dialog logic stay untouched: the snapshot cannot receive focus,
 * pointer events or a11y focus trapping.
 */
export default function DialogMotion() {
  useEffect(() => {
    if (prefersReducedMotion()) return;

    const timers = new Set<number>();

    const observer = new MutationObserver(records => {
      for (const record of records) {
        record.removedNodes.forEach(node => {
          if (!(node instanceof HTMLElement)) return;
          if (node.classList.contains("od-dialog-ghost")) return;

          const backdrop = node.matches(BACKDROP_SELECTOR)
            ? node
            : node.querySelector(BACKDROP_SELECTOR);
          if (!backdrop) return;

          const shellClass = document.querySelector(".app-root.od-shell-v2")
            ? "od-shell-v2"
            : "inventory-shell";

          const wrapper = document.createElement("div");
          wrapper.className = `app-root ${shellClass} od-dialog-ghost`;
          wrapper.setAttribute("aria-hidden", "true");
          wrapper.setAttribute("inert", "");

          const ghost = backdrop.cloneNode(true) as HTMLElement;
          // Duplicate ids and dialog roles would confuse a11y helpers/tests.
          if (ghost.hasAttribute("id")) ghost.removeAttribute("id");
          ghost.querySelectorAll("[id]").forEach(element => {
            element.removeAttribute("id");
          });
          ghost
            .querySelectorAll('[role="dialog"], [role="alertdialog"]')
            .forEach(element => {
              element.removeAttribute("role");
              element.removeAttribute("aria-modal");
            });
          wrapper.appendChild(ghost);
          document.body.appendChild(wrapper);

          const timer = window.setTimeout(() => {
            wrapper.remove();
            timers.delete(timer);
          }, EXIT_MS + EXIT_BUFFER_MS);
          timers.add(timer);
        });
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      timers.forEach(timer => window.clearTimeout(timer));
      document
        .querySelectorAll(".od-dialog-ghost")
        .forEach(element => element.remove());
    };
  }, []);

  return null;
}
