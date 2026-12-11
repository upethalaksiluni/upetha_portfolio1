import type { TargetAndTransition, Variants } from "motion/react";

import { ANIMATION_CONFIG } from "@/config/animation.config";

import type { AnimationOptions, AnimationPreset, StaggerAnimationOptions } from "@/types/animation";

function clampNumber(value: number, minimum: number, maximum: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(Math.max(value, minimum), maximum);
}

function getHiddenState(preset: AnimationPreset, distance: number): TargetAndTransition {
  switch (preset) {
    case "fade":
      return {
        opacity: 0,
      };

    case "fade-up":
      return {
        opacity: 0,
        y: distance,
      };

    case "fade-down":
      return {
        opacity: 0,
        y: -distance,
      };

    case "fade-left":
      return {
        opacity: 0,
        x: distance,
      };

    case "fade-right":
      return {
        opacity: 0,
        x: -distance,
      };

    case "scale":
      return {
        opacity: 0,
        scale: ANIMATION_CONFIG.scale.initial,
      };
  }
}

function getVisibleState(preset: AnimationPreset): TargetAndTransition {
  switch (preset) {
    case "fade":
      return {
        opacity: 1,
      };

    case "fade-up":
    case "fade-down":
      return {
        opacity: 1,
        y: 0,
      };

    case "fade-left":
    case "fade-right":
      return {
        opacity: 1,
        x: 0,
      };

    case "scale":
      return {
        opacity: 1,
        scale: ANIMATION_CONFIG.scale.normal,
      };
  }
}

export function createAnimationVariants(options: AnimationOptions = {}): Variants {
  const {
    preset = ANIMATION_CONFIG.defaultPreset,
    duration = ANIMATION_CONFIG.defaultDuration,
    delay = 0,
    distance = ANIMATION_CONFIG.distance.normal,
    reducedMotion = false,
  } = options;

  const safeDelay = clampNumber(delay, 0, ANIMATION_CONFIG.limits.maximumDelay, 0);

  const safeDistance = clampNumber(
    distance,
    0,
    ANIMATION_CONFIG.limits.maximumDistance,
    ANIMATION_CONFIG.distance.normal,
  );

  const visibleState = getVisibleState(preset);

  if (reducedMotion) {
    return {
      hidden: visibleState,

      visible: {
        ...visibleState,

        transition: {
          duration: 0,
          delay: 0,
        },
      },
    };
  }

  return {
    hidden: getHiddenState(preset, safeDistance),

    visible: {
      ...visibleState,

      transition: {
        duration: ANIMATION_CONFIG.durations[duration],

        delay: safeDelay,

        ease: ANIMATION_CONFIG.easings.enter,
      },
    },
  };
}

export function createStaggerVariants(options: StaggerAnimationOptions = {}): Variants {
  const {
    staggerChildren = ANIMATION_CONFIG.stagger.normal,

    delayChildren = 0,

    reducedMotion = false,
  } = options;

  const safeStagger = clampNumber(
    staggerChildren,
    0,
    ANIMATION_CONFIG.limits.maximumStagger,
    ANIMATION_CONFIG.stagger.normal,
  );

  const safeDelay = clampNumber(delayChildren, 0, ANIMATION_CONFIG.limits.maximumDelay, 0);

  return {
    hidden: {},

    visible: {
      transition: {
        staggerChildren: reducedMotion ? 0 : safeStagger,

        delayChildren: reducedMotion ? 0 : safeDelay,
      },
    },
  };
}

export const fadeVariants = createAnimationVariants({
  preset: "fade",
});

export const fadeUpVariants = createAnimationVariants({
  preset: "fade-up",
});

export const fadeDownVariants = createAnimationVariants({
  preset: "fade-down",
});

export const fadeLeftVariants = createAnimationVariants({
  preset: "fade-left",
});

export const fadeRightVariants = createAnimationVariants({
  preset: "fade-right",
});

export const scaleVariants = createAnimationVariants({
  preset: "scale",
});

export const staggerVariants = createStaggerVariants();
