"use client";

import {
  createContext,
  useMemo,
  useSyncExternalStore,
} from "react";

import type { ReactNode } from "react";

import {
  isThemePreference,
  THEME_CONFIG,
} from "@/config/theme.config";

import type {
  ResolvedTheme,
  ThemeContextValue,
  ThemePreference,
} from "@/types/theme";

export const ThemeContext =
  createContext<ThemeContextValue | null>(null);

const THEME_CHANGE_EVENT = "portfolio-theme-change";

function getPreference(): ThemePreference {
  if (typeof document === "undefined") {
    return THEME_CONFIG.defaultPreference;
  }

  const preference =
    document.documentElement.getAttribute(
      THEME_CONFIG.preferenceAttribute,
    );

  return isThemePreference(preference)
    ? preference
    : THEME_CONFIG.defaultPreference;
}

function getResolvedTheme(): ResolvedTheme {
  if (typeof document === "undefined") {
    return THEME_CONFIG.defaultResolvedTheme;
  }

  const theme =
    document.documentElement.getAttribute(
      THEME_CONFIG.themeAttribute,
    );

  return theme === "light" ? "light" : "dark";
}

function getServerPreference(): ThemePreference {
  return THEME_CONFIG.defaultPreference;
}

function getServerResolvedTheme(): ResolvedTheme {
  return THEME_CONFIG.defaultResolvedTheme;
}

function resolveTheme(
  preference: ThemePreference,
): ResolvedTheme {
  if (preference !== "system") {
    return preference;
  }

  return window.matchMedia(THEME_CONFIG.mediaQuery)
    .matches
    ? "dark"
    : "light";
}

function applyTheme(
  preference: ThemePreference,
  persist: boolean,
): void {
  const resolvedTheme = resolveTheme(preference);

  document.documentElement.setAttribute(
    THEME_CONFIG.themeAttribute,
    resolvedTheme,
  );

  document.documentElement.setAttribute(
    THEME_CONFIG.preferenceAttribute,
    preference,
  );

  if (persist) {
    try {
      window.localStorage.setItem(
        THEME_CONFIG.storageKey,
        preference,
      );
    } catch {
      // Theme remains available without persistence.
    }
  }

  window.dispatchEvent(
    new Event(THEME_CHANGE_EVENT),
  );
}

function setTheme(
  preference: ThemePreference,
): void {
  applyTheme(preference, true);
}

function subscribe(
  onStoreChange: () => void,
): () => void {
  const mediaQuery = window.matchMedia(
    THEME_CONFIG.mediaQuery,
  );

  function handleSystemChange(): void {
    if (getPreference() === "system") {
      applyTheme("system", false);
    }
  }

  function handleStorageChange(
    event: StorageEvent,
  ): void {
    if (
      event.key !== THEME_CONFIG.storageKey &&
      event.key !== null
    ) {
      return;
    }

    const preference = isThemePreference(
      event.newValue,
    )
      ? event.newValue
      : THEME_CONFIG.defaultPreference;

    applyTheme(preference, false);
  }

  window.addEventListener(
    THEME_CHANGE_EVENT,
    onStoreChange,
  );

  window.addEventListener(
    "storage",
    handleStorageChange,
  );

  mediaQuery.addEventListener(
    "change",
    handleSystemChange,
  );

  return () => {
    window.removeEventListener(
      THEME_CHANGE_EVENT,
      onStoreChange,
    );

    window.removeEventListener(
      "storage",
      handleStorageChange,
    );

    mediaQuery.removeEventListener(
      "change",
      handleSystemChange,
    );
  };
}

interface ThemeProviderProps {
  children: ReactNode;
}

export default function ThemeProvider({
  children,
}: Readonly<ThemeProviderProps>) {
  const preference = useSyncExternalStore(
    subscribe,
    getPreference,
    getServerPreference,
  );

  const resolvedTheme = useSyncExternalStore(
    subscribe,
    getResolvedTheme,
    getServerResolvedTheme,
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedTheme,
      setTheme,
    }),
    [preference, resolvedTheme],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}
