"use client";

import { useContext } from "react";

import { ThemeContext } from "@/components/providers/ThemeProvider";

import type { ThemeContextValue } from "@/types/theme";

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);

  if (context === null) {
    throw new Error(
      "useTheme must be used within a ThemeProvider.",
    );
  }

  return context;
}
