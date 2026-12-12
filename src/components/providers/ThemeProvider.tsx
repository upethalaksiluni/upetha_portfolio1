"use client";

import { createContext, useMemo, useSyncExternalStore } from "react";

import type { ReactNode } from "react";

import { isThemePreference, THEME_CONFIG } from "@/config/theme.config";

import {
  getBrowserMediaQuery,
  matchesBrowserMediaQuery,
  subscribeToMediaQuery,
} from "@/lib/utils/browser-media-query";

import type { MediaQueryCleanup } from "@/lib/utils/browser-media-query";

import type { ResolvedTheme, ThemeContextValue, ThemePreference } from "@/types/theme";

export const ThemeContext = createContext<ThemeContextValue | null>(null);

const THEME_CHANGE_EVENT = "portfolio-theme-change";

type StoreListener = () => void;

const subscribers = new Set<StoreListener>();

let isListening = false;

let mediaQueryCleanup: MediaQueryCleanup | null = null;

/**
 * Read the current preference from the document.
 *
 * The root attributes are initialized before hydration
 * and remain the external store's source of truth.
 */
function getPreference(): ThemePreference {
  if (typeof document === "undefined") {
    return THEME_CONFIG.defaultPreference;
  }

  const preference = document.documentElement.getAttribute(THEME_CONFIG.preferenceAttribute);

  return isThemePreference(preference) ? preference : THEME_CONFIG.defaultPreference;
}

/**
 * Read the resolved theme from the document.
 */
function getResolvedTheme(): ResolvedTheme {
  if (typeof document === "undefined") {
    return THEME_CONFIG.defaultResolvedTheme;
  }

  const theme = document.documentElement.getAttribute(THEME_CONFIG.themeAttribute);

  if (theme === "dark" || theme === "light") {
    return theme;
  }

  return THEME_CONFIG.defaultResolvedTheme;
}

/**
 * Stable server-side preference snapshot.
 */
function getServerPreference(): ThemePreference {
  return THEME_CONFIG.defaultPreference;
}

/**
 * Stable server-side resolved theme snapshot.
 */
function getServerResolvedTheme(): ResolvedTheme {
  return THEME_CONFIG.defaultResolvedTheme;
}

/**
 * Resolve the selected theme.
 *
 * Explicit preferences do not depend on browser
 * media-query support.
 */
function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference !== "system") {
    return preference;
  }

  const fallback = THEME_CONFIG.defaultResolvedTheme === "dark";

  return matchesBrowserMediaQuery(THEME_CONFIG.mediaQuery, fallback) ? "dark" : "light";
}

/**
 * Synchronize the document without writing to storage.
 */
function synchronizeDocument(preference: ThemePreference): void {
  if (typeof document === "undefined") {
    return;
  }

  const resolvedTheme = resolveTheme(preference);

  document.documentElement.setAttribute(THEME_CONFIG.themeAttribute, resolvedTheme);

  document.documentElement.setAttribute(THEME_CONFIG.preferenceAttribute, preference);
}

/**
 * Apply a theme preference.
 *
 * Storage failures must not prevent the theme
 * from being applied to the current document.
 */
function applyTheme(preference: ThemePreference, persist: boolean): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  synchronizeDocument(preference);

  if (persist) {
    try {
      window.localStorage.setItem(THEME_CONFIG.storageKey, preference);
    } catch {
      // Theme remains available without persistence.
    }
  }

  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

/**
 * Public theme preference setter.
 */
function setTheme(preference: ThemePreference): void {
  if (!isThemePreference(preference)) {
    return;
  }

  applyTheme(preference, true);
}

/**
 * Notify all currently active external-store
 * subscribers.
 */
function notifySubscribers(): void {
  if (!isListening) {
    return;
  }

  for (const subscriber of Array.from(subscribers)) {
    if (subscribers.has(subscriber)) {
      subscriber();
    }
  }
}

/**
 * React to operating-system color-scheme changes.
 *
 * Explicit user preferences always take precedence.
 */
function handleSystemChange(): void {
  if (!isListening) {
    return;
  }

  if (getPreference() === "system") {
    applyTheme("system", false);
  }
}

/**
 * Accept only storage events originating from
 * this document's localStorage area.
 */
function handleStorageChange(event: StorageEvent): void {
  if (!isListening) {
    return;
  }

  try {
    if (event.storageArea === null || event.storageArea !== window.localStorage) {
      return;
    }
  } catch {
    // Storage access may be denied.
    return;
  }

  if (event.key !== THEME_CONFIG.storageKey && event.key !== null) {
    return;
  }

  const preference =
    event.key !== null && isThemePreference(event.newValue)
      ? event.newValue
      : THEME_CONFIG.defaultPreference;

  applyTheme(preference, false);
}

/**
 * Register one shared set of native listeners.
 *
 * Both useSyncExternalStore subscriptions and any
 * additional provider instances reuse this lifecycle.
 */
function startListening(): void {
  if (isListening || typeof window === "undefined") {
    return;
  }

  isListening = true;

  window.addEventListener(THEME_CHANGE_EVENT, notifySubscribers);

  window.addEventListener("storage", handleStorageChange);

  const mediaQuery = getBrowserMediaQuery(THEME_CONFIG.mediaQuery);

  mediaQueryCleanup = subscribeToMediaQuery(mediaQuery, handleSystemChange);

  synchronizeDocument(getPreference());
}

/**
 * Release the shared native listeners.
 *
 * The listening flag is cleared before cleanup,
 * preventing stale callbacks from updating the store.
 */
function stopListening(): void {
  isListening = false;

  const cleanup = mediaQueryCleanup;

  mediaQueryCleanup = null;

  if (typeof window !== "undefined") {
    try {
      window.removeEventListener(THEME_CHANGE_EVENT, notifySubscribers);
    } catch {
      // Continue releasing other resources.
    }

    try {
      window.removeEventListener("storage", handleStorageChange);
    } catch {
      // Continue releasing other resources.
    }
  }

  if (cleanup) {
    try {
      cleanup();
    } catch {
      // Logical cleanup remains effective.
    }
  }
}

/**
 * Subscribe an external-store consumer.
 *
 * Each subscription receives an independent wrapper
 * so repeated registrations of the same callback
 * remain independently removable.
 */
function subscribe(onStoreChange: StoreListener): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const subscriber = (): void => {
    onStoreChange();
  };

  subscribers.add(subscriber);

  if (subscribers.size === 1) {
    try {
      startListening();
    } catch (error) {
      subscribers.delete(subscriber);

      stopListening();

      throw error;
    }
  }

  let active = true;

  return () => {
    if (!active) {
      return;
    }

    active = false;

    subscribers.delete(subscriber);

    if (subscribers.size === 0) {
      stopListening();
    }
  };
}

interface ThemeProviderProps {
  children: ReactNode;
}

export default function ThemeProvider({ children }: Readonly<ThemeProviderProps>) {
  const preference = useSyncExternalStore(subscribe, getPreference, getServerPreference);

  const resolvedTheme = useSyncExternalStore(subscribe, getResolvedTheme, getServerResolvedTheme);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedTheme,
      setTheme,
    }),
    [preference, resolvedTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
