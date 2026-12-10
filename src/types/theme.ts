export const THEME_PREFERENCES = [
  "dark",
  "light",
  "system",
] as const;

export type ThemePreference =
  (typeof THEME_PREFERENCES)[number];

export type ResolvedTheme = "dark" | "light";

export interface ThemeContextValue {
  preference: ThemePreference;

  resolvedTheme: ResolvedTheme;

  setTheme: (preference: ThemePreference) => void;
}
