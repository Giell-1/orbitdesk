"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";

export type Theme = "dark" | "light";

const STORAGE_KEY = "orbitdesk-theme";
const COOKIE_KEY = "orbitdesk-theme";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  /** Applies a server-configured default only when the user has no saved choice. */
  applyDefault: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isTheme(value: unknown): value is Theme {
  return value === "dark" || value === "light";
}

function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

/** Used only when the user has never made an explicit choice. */
function systemTheme(): Theme {
  if (typeof window === "undefined" || !window.matchMedia) return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

function storedTheme(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function persistTheme(theme: Theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* storage can be unavailable in private contexts */
  }
  document.cookie = `${COOKIE_KEY}=${theme}; path=/; max-age=${COOKIE_MAX_AGE}; samesite=lax`;
}

/** Slow colour morph between palettes. Keep in sync with redesign.css. */
const THEME_TRANSITION_CLASS = "od-theme-transition";
const THEME_TRANSITION_MS = 1200;
let themeTransitionTimer: number | null = null;

function prefersReducedMotion() {
  return Boolean(
    typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/** Fallback fade for browsers without the View Transitions API. */
function beginThemeTransition() {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  if (prefersReducedMotion()) return;

  const root = document.documentElement;
  root.classList.add(THEME_TRANSITION_CLASS);
  if (themeTransitionTimer !== null) window.clearTimeout(themeTransitionTimer);
  themeTransitionTimer = window.setTimeout(() => {
    root.classList.remove(THEME_TRANSITION_CLASS);
    themeTransitionTimer = null;
  }, THEME_TRANSITION_MS);
}

type ThemeViewTransition = {
  finished: Promise<void>;
  skipTransition: () => void;
};

let runningThemeTransition: ThemeViewTransition | null = null;

/**
 * Switches the palette with one slow dissolve.
 *
 * Surfaces such as the shell backdrop, sidebar and buttons are painted with
 * gradients, which CSS cannot interpolate — a longer per-property fade would
 * make those areas snap while solid colours eased. A root view transition
 * cross-fades the whole rendered interface instead, so every element morphs
 * together and the new palette is only painted once.
 */
function switchTheme(apply: () => void) {
  if (typeof document === "undefined" || typeof window === "undefined") {
    apply();
    return;
  }

  if (prefersReducedMotion()) {
    apply();
    return;
  }

  const doc = document as Document & {
    startViewTransition?: (callback: () => void) => ThemeViewTransition;
  };

  if (typeof doc.startViewTransition !== "function" || doc.visibilityState !== "visible") {
    beginThemeTransition();
    apply();
    return;
  }

  try {
    // A toggle during the morph supersedes it instead of stacking snapshots.
    runningThemeTransition?.skipTransition();
    const transition = doc.startViewTransition(() => {
      // The new palette has to be committed before the browser captures it.
      flushSync(apply);
    });
    runningThemeTransition = transition;
    transition.finished.finally(() => {
      if (runningThemeTransition === transition) runningThemeTransition = null;
    });
  } catch {
    beginThemeTransition();
    apply();
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("dark");
  const [ready, setReady] = useState(false);
  const defaultRef = useRef<Theme | null>(null);

  const commitTheme = useCallback((next: Theme) => {
    setThemeState(next);
    applyTheme(next);
    persistTheme(next);
  }, []);

  const setTheme = useCallback(
    (next: Theme) => {
      switchTheme(() => commitTheme(next));
    },
    [commitTheme]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  const applyDefault = useCallback((next: Theme) => {
    defaultRef.current = next;
    // Only seed the default while no explicit preference exists.
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }
    if (!isTheme(stored)) commitTheme(next);
  }, [commitTheme]);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }

    const initial = isTheme(stored)
      ? stored
      : defaultRef.current ?? (isTheme(document.documentElement.dataset.theme) ? (document.documentElement.dataset.theme as Theme) : systemTheme());

    setThemeState(initial);
    applyTheme(initial);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    applyTheme(theme);
    persistTheme(theme);
  }, [ready, theme]);

  // Follow the operating-system preference live, but never override a saved
  // choice: once the user toggles, localStorage owns the theme.
  useEffect(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onSystemChange = (event: MediaQueryListEvent) => {
      if (isTheme(storedTheme())) return;
      const next: Theme = event.matches ? "light" : "dark";
      setThemeState(next);
      applyTheme(next);
    };
    media.addEventListener("change", onSystemChange);
    return () => media.removeEventListener("change", onSystemChange);
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !isTheme(event.newValue)) return;
      setThemeState(event.newValue);
      applyTheme(event.newValue);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme, applyDefault }),
    [applyDefault, setTheme, theme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return context;
}
