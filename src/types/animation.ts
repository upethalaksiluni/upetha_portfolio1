export type AnimationDirection = "up" | "down" | "left" | "right" | "none";

export type AnimationPreset =
  "fade" | "fade-up" | "fade-down" | "fade-left" | "fade-right" | "scale";

export type AnimationDuration = "fast" | "normal" | "slow" | "enter";

export type AnimationEasing = "standard" | "enter";

export type AnimationPreference = "system" | "reduced" | "disabled";

export type AnimationState = "hidden" | "visible";

export interface AnimationOptions {
  readonly preset?: AnimationPreset;

  readonly duration?: AnimationDuration;

  readonly delay?: number;

  readonly distance?: number;

  readonly reducedMotion?: boolean;
}

export interface StaggerAnimationOptions {
  readonly staggerChildren?: number;

  readonly delayChildren?: number;

  readonly reducedMotion?: boolean;
}

export interface AnimationContextValue {
  readonly preference: AnimationPreference;

  readonly shouldReduceMotion: boolean;

  readonly animationsEnabled: boolean;

  readonly setPreference: (preference: AnimationPreference) => void;
}
