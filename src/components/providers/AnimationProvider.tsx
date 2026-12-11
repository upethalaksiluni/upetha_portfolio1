"use client";

import { createContext, useMemo, useSyncExternalStore } from "react";

import type { ReactNode } from "react";

import { MotionConfig } from "motion/react";

import { ANIMATION_CONFIG } from "@/config/animation.config";

import {
  getAnimationPreference,
  getResolvedMotion,
  getServerAnimationPreference,
  getServerResolvedMotion,
  setAnimationPreference,
  subscribeToAnimation,
} from "@/lib/animation/animation-store";

import type { AnimationContextValue } from "@/types/animation";

export const AnimationContext = createContext<AnimationContextValue | null>(null);

interface AnimationProviderProps {
  readonly children: ReactNode;
}

export default function AnimationProvider({ children }: AnimationProviderProps) {
  const preference = useSyncExternalStore(
    subscribeToAnimation,
    getAnimationPreference,
    getServerAnimationPreference,
  );

  const resolvedMotion = useSyncExternalStore(
    subscribeToAnimation,
    getResolvedMotion,
    getServerResolvedMotion,
  );

  const shouldReduceMotion = resolvedMotion !== "full";

  const animationsEnabled = resolvedMotion !== "disabled";

  const contextValue = useMemo<AnimationContextValue>(
    () => ({
      preference,

      shouldReduceMotion,

      animationsEnabled,

      setPreference: setAnimationPreference,
    }),
    [preference, shouldReduceMotion, animationsEnabled],
  );

  return (
    <AnimationContext.Provider value={contextValue}>
      <MotionConfig
        reducedMotion={shouldReduceMotion ? "always" : "user"}
        transition={{
          duration: shouldReduceMotion ? 0 : ANIMATION_CONFIG.durations.normal,

          ease: ANIMATION_CONFIG.easings.enter,
        }}
      >
        {children}
      </MotionConfig>
    </AnimationContext.Provider>
  );
}
