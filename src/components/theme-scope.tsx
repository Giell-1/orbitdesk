"use client";

import type { ReactNode } from "react";
import AmbientNetwork from "@/components/ambient-network";
import { useTheme } from "@/components/theme-provider";

/**
 * React-owned theme scope. Legacy light rules are written against
 * `.app-root[data-theme]`, so the attribute must be rendered by React
 * (not patched onto server markup) to keep hydration clean.
 */
export default function ThemeScope({ children }: { children: ReactNode }) {
  const { theme } = useTheme();

  return (
    <div className="app-root od-theme-scope" data-theme={theme}>
      <AmbientNetwork />
      {children}
    </div>
  );
}
