"use client";

import OdIcon from "@/components/od-icon";
import { useTheme } from "@/components/theme-provider";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      className={`theme-mode-switch ${className}`.trim()}
      role="group"
      aria-label="Appearance mode"
    >
      <button
        type="button"
        className={`theme-mode-button ${theme === "dark" ? "active" : ""}`}
        aria-pressed={theme === "dark"}
        onClick={() => setTheme("dark")}
        title="Dark mode"
      >
        <OdIcon name="moon" size={14} />
        <small>Dark</small>
      </button>
      <button
        type="button"
        className={`theme-mode-button ${theme === "light" ? "active" : ""}`}
        aria-pressed={theme === "light"}
        onClick={() => setTheme("light")}
        title="Light mode"
      >
        <OdIcon name="sun" size={14} />
        <small>Light</small>
      </button>
    </div>
  );
}
