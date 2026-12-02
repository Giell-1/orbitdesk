"use client";

import OdIcon from "@/components/od-icon";
import { useTheme } from "@/components/theme-provider";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const nextMode = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      className={`theme-mode-switch ${className}`.trim()}
      onClick={() => setTheme(nextMode)}
      title={`Switch to ${nextMode} mode`}
      aria-label={`Switch to ${nextMode} mode`}
      aria-pressed={theme === "light"}
      data-theme-mode={theme}
      data-tooltip={`Switch to ${nextMode} mode`}
    >
      <span className="od-theme-icon-stack" aria-hidden="true">
        <span className="od-theme-icon od-theme-icon-sun">
          <OdIcon name="sun" size={17} />
        </span>
        <span className="od-theme-icon od-theme-icon-moon">
          <OdIcon name="moon" size={17} />
        </span>
      </span>
    </button>
  );
}
