import type {
  AnimationDuration,
  AnimationEasing,
  AnimationPreference,
  AnimationPreset,
} from "@/types/animation";

type CubicBezier = [number, number, number, number];

const durations: Readonly<Record<AnimationDuration, number>> = {
  fast: 0.15,
  normal: 0.25,
  slow: 0.4,
  enter: 0.6,
};

const easings: Readonly<Record<AnimationEasing, CubicBezier>> = {
  standard: [0.4, 0, 0.2, 1],
  enter: [0.16, 1, 0.3, 1],
};

export const ANIMATION_CONFIG = {
  storageKey: "upetha-portfolio-animation",

  changeEvent: "portfolio-animation-change",

  preferenceAttribute: "data-animation-preference",

  motionAttribute: "data-motion",

  mediaQuery: "(prefers-reduced-motion: reduce)",

  defaultPreference: "system" as AnimationPreference,

  defaultPreset: "fade-up" as AnimationPreset,

  defaultDuration: "enter" as AnimationDuration,

  durations,

  easings,

  distance: {
    small: 8,
    normal: 20,
    large: 32,
  },

  scale: {
    initial: 0.96,
    normal: 1,
    hover: 1.02,
    pressed: 0.98,
  },

  stagger: {
    fast: 0.04,
    normal: 0.08,
    slow: 0.12,
  },

  viewport: {
    once: true,
    amount: 0.15,
  },

  reducedMotion: {
    duration: 0,
    delay: 0,
    distance: 0,
    stagger: 0,
  },

  limits: {
    maximumDelay: 2,
    maximumDistance: 64,
    maximumStagger: 0.3,
  },
} as const;

export function isAnimationPreference(value: unknown): value is AnimationPreference {
  return value === "system" || value === "reduced" || value === "disabled";
}

export const ANIMATION_INITIALIZATION_SCRIPT = `
(function () {
  var config = ${JSON.stringify(ANIMATION_CONFIG)};
  var preference = config.defaultPreference;

  try {
    var stored = window.localStorage.getItem(
      config.storageKey
    );

    if (
      stored === "system" ||
      stored === "reduced" ||
      stored === "disabled"
    ) {
      preference = stored;
    }
  } catch (error) {
    // Animation preferences remain usable without storage.
  }

  var systemReduced = true;

  try {
    if (typeof window.matchMedia === "function") {
      var mediaQuery = window.matchMedia(
        config.mediaQuery
      );

      if (
        mediaQuery &&
        typeof mediaQuery.matches === "boolean"
      ) {
        systemReduced = mediaQuery.matches;
      }
    }
  } catch (error) {
    // Prefer reduced motion when browser capability is uncertain.
    systemReduced = true;
  }

  var motion = "full";

  if (preference === "disabled") {
    motion = "disabled";
  } else if (
    preference === "reduced" ||
    systemReduced
  ) {
    motion = "reduced";
  }

  document.documentElement.setAttribute(
    config.preferenceAttribute,
    preference
  );

  document.documentElement.setAttribute(
    config.motionAttribute,
    motion
  );
})();
`;
