"use client";

import { useContext } from "react";

import { AnimationContext } from "@/components/providers/AnimationProvider";

import type { AnimationContextValue } from "@/types/animation";

export function useAnimation(): AnimationContextValue {
  const context = useContext(AnimationContext);

  if (context === null) {
    throw new Error("useAnimation must be used within an AnimationProvider.");
  }

  return context;
}
