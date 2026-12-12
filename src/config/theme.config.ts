import type { ResolvedTheme, ThemePreference } from "@/types/theme";

export const THEME_CONFIG = {
  storageKey: "upetha-portfolio-theme",

  defaultPreference: "dark" as ThemePreference,

  defaultResolvedTheme: "dark" as ResolvedTheme,

  mediaQuery: "(prefers-color-scheme: dark)",

  themeAttribute: "data-theme",

  preferenceAttribute: "data-theme-preference",
} as const;

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "dark" || value === "light" || value === "system";
}

export const THEME_INITIALIZATION_SCRIPT = `
(function () {
  var config = ${JSON.stringify(THEME_CONFIG)};

  var preference = config.defaultPreference;

  try {
    var stored = window.localStorage.getItem(
      config.storageKey
    );

    if (
      stored === "dark" ||
      stored === "light" ||
      stored === "system"
    ) {
      preference = stored;
    }
  } catch (error) {
    // Storage may be unavailable.
  }

  var resolvedTheme = config.defaultResolvedTheme;

  if (preference === "dark" || preference === "light") {
    resolvedTheme = preference;
  } else if (preference === "system") {
    try {
      if (typeof window.matchMedia === "function") {
        var mediaQuery = window.matchMedia(
          config.mediaQuery
        );

        var matches = mediaQuery
          ? mediaQuery.matches
          : undefined;

        if (typeof matches === "boolean") {
          resolvedTheme = matches
            ? "dark"
            : "light";
        }
      }
    } catch (error) {
      // Preserve the configured fallback theme.
      resolvedTheme = config.defaultResolvedTheme;
    }
  }

  document.documentElement.setAttribute(
    config.themeAttribute,
    resolvedTheme
  );

  document.documentElement.setAttribute(
    config.preferenceAttribute,
    preference
  );
})();
`;
