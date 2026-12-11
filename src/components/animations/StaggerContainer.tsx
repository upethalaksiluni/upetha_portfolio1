"use client";

import { Children, createContext } from "react";

import type { ReactNode } from "react";

import { ANIMATION_CONFIG } from "@/config/animation.config";

interface StaggerContextValue {
  readonly delay: number;
}

export const StaggerContext = createContext<StaggerContextValue>({
  delay: 0,
});

export interface StaggerContainerProps {
  readonly children: ReactNode;

  readonly className?: string;

  readonly staggerChildren?: number;

  readonly delayChildren?: number;
}

function clamp(value: number, maximum: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(Math.max(value, 0), maximum);
}

export default function StaggerContainer({
  children,
  className,
  staggerChildren = ANIMATION_CONFIG.stagger.normal,
  delayChildren = 0,
}: StaggerContainerProps) {
  const safeStagger = clamp(
    staggerChildren,
    ANIMATION_CONFIG.limits.maximumStagger,
    ANIMATION_CONFIG.stagger.normal,
  );

  const safeDelay = clamp(delayChildren, ANIMATION_CONFIG.limits.maximumDelay, 0);

  return (
    <div className={className} data-animation-component="stagger-container">
      {Children.map(children, (child, index) => {
        const delay = Math.min(
          safeDelay + index * safeStagger,
          ANIMATION_CONFIG.limits.maximumDelay,
        );

        return <StaggerContext.Provider value={{ delay }}>{child}</StaggerContext.Provider>;
      })}
    </div>
  );
}
