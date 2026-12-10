"use client";

import { Monitor, Moon, Sun } from "lucide-react";

import { useTheme } from "@/hooks/useTheme";
import { useHydrated } from "@/hooks/useHydrated";

import type { ThemePreference } from "@/types/theme";

const themeOptions = [
  {
    value: "dark",
    label: "Dark",
    icon: Moon,
  },
  {
    value: "light",
    label: "Light",
    icon: Sun,
  },
  {
    value: "system",
    label: "System",
    icon: Monitor,
  },
] as const;

export default function ThemeSwitcher() {
  const isHydrated = useHydrated();

  const { preference, resolvedTheme, setTheme } = useTheme();

  function handleThemeChange(theme: ThemePreference): void {
    if (!isHydrated) {
      return;
    }

    setTheme(theme);
  }

  return (
    <div className="theme-switcher" data-hydrated={isHydrated}>
      <div
        className="theme-switcher-controls"
        role="group"
        aria-label="Colour theme preference"
        aria-busy={!isHydrated}
      >
        {themeOptions.map((option) => {
          const Icon = option.icon;

          const isActive = preference === option.value;

          return (
            <button
              key={option.value}
              type="button"
              className="theme-option"
              aria-pressed={isActive}
              data-active={isActive}
              disabled={!isHydrated}
              onClick={() => handleThemeChange(option.value)}
            >
              <Icon size={16} strokeWidth={1.8} aria-hidden="true" />

              <span>{option.label}</span>
            </button>
          );
        })}
      </div>

      <span className="theme-switcher-status" aria-live="polite">
        Active theme: {resolvedTheme}
      </span>
    </div>
  );
}
