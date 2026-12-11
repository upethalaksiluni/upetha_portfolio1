"use client";

import type { CSSProperties, ReactNode } from "react";

import { ANIMATION_CONFIG } from "@/config/animation.config";

import { useViewportAnimation } from "@/hooks/useViewportAnimation";

import type { AnimationDuration, AnimationPreset } from "@/types/animation";

export interface RevealProps {
  readonly children: ReactNode;

  readonly className?: string;

  readonly preset?: AnimationPreset;

  readonly duration?: AnimationDuration;

  readonly delay?: number;

  readonly distance?: number;

  readonly decorative?: boolean;
}

function clamp(value: number, minimum: number, maximum: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(Math.max(value, minimum), maximum);
}

export default function Reveal({
  children,
  className,
  preset = ANIMATION_CONFIG.defaultPreset,
  duration = ANIMATION_CONFIG.defaultDuration,
  delay = 0,
  distance = ANIMATION_CONFIG.distance.normal,
  decorative = false,
}: RevealProps) {
  const { elementRef, canAnimate } = useViewportAnimation<HTMLDivElement>({
    threshold: ANIMATION_CONFIG.viewport.amount,
  });

  const safeDelay = clamp(delay, 0, ANIMATION_CONFIG.limits.maximumDelay, 0);

  const safeDistance = clamp(
    distance,
    0,
    ANIMATION_CONFIG.limits.maximumDistance,
    ANIMATION_CONFIG.distance.normal,
  );

  const style = {
    "--reveal-duration": `${ANIMATION_CONFIG.durations[duration]}s`,

    "--reveal-delay": `${safeDelay}s`,

    "--reveal-distance": `${safeDistance}px`,

    "--reveal-opacity": decorative ? 0 : 0.85,

    "--reveal-scale": ANIMATION_CONFIG.scale.initial,
  } as CSSProperties;

  const classes = ["viewport-reveal", className].filter(Boolean).join(" ");

  return (
    <div
      ref={elementRef}
      className={classes}
      style={style}
      data-animation-component="reveal"
      data-animation-preset={preset}
      data-animation-enabled={canAnimate}
      aria-hidden={decorative || undefined}
    >
      {children}
    </div>
  );
}
