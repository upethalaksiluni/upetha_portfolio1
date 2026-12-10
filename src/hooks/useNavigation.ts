"use client";

import {
  useContext,
} from "react";

import {
  NavigationContext,
} from "@/components/providers/NavigationProvider";

import type {
  NavigationContextValue,
} from "@/types/navigation";

export function useNavigation():
  NavigationContextValue {
  const context =
    useContext(NavigationContext);

  if (context === undefined) {
    throw new Error(
      "useNavigation must be used within a NavigationProvider.",
    );
  }

  return context;
}
