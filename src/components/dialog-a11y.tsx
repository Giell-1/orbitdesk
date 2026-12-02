"use client";

import { useEffect } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function isVisible(element: HTMLElement) {
  return (
    element.getClientRects().length > 0 &&
    window.getComputedStyle(element).visibility !== "hidden"
  );
}

function visibleDialogs() {
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]'
    )
  ).filter(isVisible);
}

function focusable(dialog: HTMLElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    isVisible
  );
}

/**
 * One accessibility coordinator for every custom dialog in the app. It adds
 * scroll locking, initial focus, Tab trapping and Escape-to-dismiss without
 * requiring each dialog implementation to duplicate the behaviour.
 */
export default function DialogA11y() {
  useEffect(() => {
    let openCount = 0;
    let previousFocus: HTMLElement | null = null;
    let previousOverflow = "";
    let previousPaddingRight = "";

    const restore = () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      if (previousFocus?.isConnected) previousFocus.focus();
      previousFocus = null;
    };

    const refresh = () => {
      const dialogs = visibleDialogs();

      if (dialogs.length > 0 && openCount === 0) {
        previousFocus =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        previousOverflow = document.body.style.overflow;
        previousPaddingRight = document.body.style.paddingRight;

        const scrollbar = window.innerWidth - document.documentElement.clientWidth;
        document.body.style.overflow = "hidden";
        if (scrollbar > 0) {
          document.body.style.paddingRight = `${scrollbar}px`;
        }

        const top = dialogs[dialogs.length - 1];
        if (!top.hasAttribute("tabindex")) top.tabIndex = -1;
        const target =
          top.querySelector<HTMLElement>("[autofocus]") ??
          focusable(top)[0] ??
          top;

        window.requestAnimationFrame(() => target.focus());
      } else if (dialogs.length === 0 && openCount > 0) {
        restore();
      }

      openCount = dialogs.length;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const dialogs = visibleDialogs();
      if (dialogs.length === 0) return;

      const top = dialogs[dialogs.length - 1];

      if (event.key === "Escape") {
        const dismiss =
          top.querySelector<HTMLElement>('[aria-label="Close"]') ??
          Array.from(
            top.querySelectorAll<HTMLButtonElement>(".um-dialog-actions button")
          ).find(button =>
            /^(cancel|go back|okay|done|close)$/i.test(
              button.textContent?.trim() ?? ""
            )
          );

        if (dismiss) {
          event.preventDefault();
          dismiss.click();
        }
        return;
      }

      if (event.key !== "Tab") return;

      const items = focusable(top);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !top.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !top.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    const observer = new MutationObserver(refresh);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style", "aria-hidden"],
    });

    document.addEventListener("keydown", onKeyDown, true);
    refresh();

    return () => {
      observer.disconnect();
      document.removeEventListener("keydown", onKeyDown, true);
      if (openCount > 0) restore();
    };
  }, []);

  return null;
}
