import { describe, expect, it } from "vitest";

import {
  ANIMATION_CONFIG,
  ANIMATION_INITIALIZATION_SCRIPT,
  isAnimationPreference,
} from "@/config/animation.config";

import {
  createAnimationVariants,
  createStaggerVariants,
  fadeVariants,
  fadeUpVariants,
  fadeDownVariants,
  fadeLeftVariants,
  fadeRightVariants,
  scaleVariants,
  staggerVariants,
} from "@/lib/animation/variants";

import {
  resolveMotion,
  getServerAnimationPreference,
  getServerResolvedMotion,
  getAnimationPreference,
  getResolvedMotion,
  setAnimationPreference,
} from "@/lib/animation/animation-store";

import type { AnimationPreference, AnimationPreset, AnimationDuration } from "@/types/animation";

describe("Animation configuration", () => {
  it("uses system motion preference by default", () => {
    expect(ANIMATION_CONFIG.defaultPreference).toBe("system");
  });

  it("uses the expected persistent storage key", () => {
    expect(ANIMATION_CONFIG.storageKey).toBe("upetha-portfolio-animation");
  });

  it("uses the expected document attributes", () => {
    expect(ANIMATION_CONFIG.preferenceAttribute).toBe("data-animation-preference");

    expect(ANIMATION_CONFIG.motionAttribute).toBe("data-motion");
  });

  it("uses the operating system reduced-motion query", () => {
    expect(ANIMATION_CONFIG.mediaQuery).toBe("(prefers-reduced-motion: reduce)");
  });

  it("uses once-only viewport animation", () => {
    expect(ANIMATION_CONFIG.viewport.once).toBe(true);
  });

  it("defines a valid viewport threshold", () => {
    expect(ANIMATION_CONFIG.viewport.amount).toBeGreaterThan(0);

    expect(ANIMATION_CONFIG.viewport.amount).toBeLessThanOrEqual(1);
  });

  it("defines ascending animation durations", () => {
    const durations = ANIMATION_CONFIG.durations;

    expect(durations.fast).toBeLessThan(durations.normal);

    expect(durations.normal).toBeLessThan(durations.slow);

    expect(durations.slow).toBeLessThan(durations.enter);
  });

  it("defines zero-motion accessibility values", () => {
    expect(ANIMATION_CONFIG.reducedMotion).toEqual({
      duration: 0,
      delay: 0,
      distance: 0,
      stagger: 0,
    });
  });

  it("defines positive numerical limits", () => {
    expect(ANIMATION_CONFIG.limits.maximumDelay).toBeGreaterThan(0);

    expect(ANIMATION_CONFIG.limits.maximumDistance).toBeGreaterThan(0);

    expect(ANIMATION_CONFIG.limits.maximumStagger).toBeGreaterThan(0);
  });

  it("includes initialization configuration", () => {
    expect(ANIMATION_INITIALIZATION_SCRIPT).toContain(ANIMATION_CONFIG.storageKey);

    expect(ANIMATION_INITIALIZATION_SCRIPT).toContain(ANIMATION_CONFIG.preferenceAttribute);

    expect(ANIMATION_INITIALIZATION_SCRIPT).toContain(ANIMATION_CONFIG.motionAttribute);
  });
});

describe("Animation preference validation", () => {
  const validPreferences = ["system", "reduced", "disabled"] as const;

  it.each(validPreferences)("accepts %s", (preference) => {
    expect(isAnimationPreference(preference)).toBe(true);
  });

  const invalidPreferences: Array<{
    label: string;
    preference: unknown;
  }> = [
    {
      label: "undefined",
      preference: undefined,
    },
    {
      label: "null",
      preference: null,
    },
    {
      label: "empty string",
      preference: "",
    },
    {
      label: "full",
      preference: "full",
    },
    {
      label: "normal",
      preference: "normal",
    },
    {
      label: "uppercase SYSTEM",
      preference: "SYSTEM",
    },
    {
      label: "invalid string",
      preference: "invalid",
    },
    {
      label: "number zero",
      preference: 0,
    },
    {
      label: "boolean true",
      preference: true,
    },
    {
      label: "empty object",
      preference: {},
    },
    {
      label: "empty array",
      preference: [],
    },
  ];

  it.each(invalidPreferences)("rejects invalid preference: $label", ({ preference }) => {
    expect(isAnimationPreference(preference)).toBe(false);
  });
});

describe("Resolved motion policy", () => {
  const scenarios: Array<{
    preference: AnimationPreference;
    systemReduced: boolean;
    expected: "full" | "reduced" | "disabled";
  }> = [
    {
      preference: "system",
      systemReduced: false,
      expected: "full",
    },
    {
      preference: "system",
      systemReduced: true,
      expected: "reduced",
    },
    {
      preference: "reduced",
      systemReduced: false,
      expected: "reduced",
    },
    {
      preference: "reduced",
      systemReduced: true,
      expected: "reduced",
    },
    {
      preference: "disabled",
      systemReduced: false,
      expected: "disabled",
    },
    {
      preference: "disabled",
      systemReduced: true,
      expected: "disabled",
    },
  ];

  it.each(scenarios)(
    "resolves $preference with OS reduced=$systemReduced to $expected",
    ({ preference, systemReduced, expected }) => {
      expect(resolveMotion(preference, systemReduced)).toBe(expected);
    },
  );
});

describe("Server-side animation safety", () => {
  it("returns the default server preference", () => {
    expect(getServerAnimationPreference()).toBe("system");
  });

  it("returns a conservative server motion policy", () => {
    expect(getServerResolvedMotion()).toBe("reduced");
  });

  it("reads preferences safely without document", () => {
    expect(getAnimationPreference()).toBe("system");
  });

  it("resolves motion safely without window", () => {
    expect(getResolvedMotion()).toBe("reduced");
  });

  it("handles preference changes without browser APIs", () => {
    expect(() => {
      setAnimationPreference("disabled");
    }).not.toThrow();
  });
});

describe("Animation variant generation", () => {
  it("generates the default entrance animation", () => {
    const variants = createAnimationVariants();

    expect(variants.hidden).toEqual({
      opacity: 0,
      y: ANIMATION_CONFIG.distance.normal,
    });

    expect(variants.visible).toMatchObject({
      opacity: 1,
      y: 0,

      transition: {
        duration: ANIMATION_CONFIG.durations.enter,

        delay: 0,

        ease: ANIMATION_CONFIG.easings.enter,
      },
    });
  });

  const presets: Array<{
    preset: AnimationPreset;
    hidden: Record<string, number>;
    visible: Record<string, number>;
  }> = [
    {
      preset: "fade",
      hidden: {
        opacity: 0,
      },
      visible: {
        opacity: 1,
      },
    },
    {
      preset: "fade-up",
      hidden: {
        opacity: 0,
        y: 20,
      },
      visible: {
        opacity: 1,
        y: 0,
      },
    },
    {
      preset: "fade-down",
      hidden: {
        opacity: 0,
        y: -20,
      },
      visible: {
        opacity: 1,
        y: 0,
      },
    },
    {
      preset: "fade-left",
      hidden: {
        opacity: 0,
        x: 20,
      },
      visible: {
        opacity: 1,
        x: 0,
      },
    },
    {
      preset: "fade-right",
      hidden: {
        opacity: 0,
        x: -20,
      },
      visible: {
        opacity: 1,
        x: 0,
      },
    },
    {
      preset: "scale",
      hidden: {
        opacity: 0,
        scale: 0.96,
      },
      visible: {
        opacity: 1,
        scale: 1,
      },
    },
  ];

  it.each(presets)("generates the $preset preset correctly", ({ preset, hidden, visible }) => {
    const variants = createAnimationVariants({
      preset,
      distance: 20,
    });

    expect(variants.hidden).toEqual(hidden);

    expect(variants.visible).toMatchObject(visible);
  });

  it.each(presets)("suppresses the $preset preset under reduced motion", ({ preset, visible }) => {
    const variants = createAnimationVariants({
      preset,

      reducedMotion: true,

      delay: 1,

      distance: 40,
    });

    expect(variants.hidden).toEqual(visible);

    expect(variants.visible).toEqual({
      ...visible,

      transition: {
        duration: 0,
        delay: 0,
      },
    });
  });

  const durations: AnimationDuration[] = ["fast", "normal", "slow", "enter"];

  it.each(durations)("uses the configured %s duration", (duration) => {
    const variants = createAnimationVariants({
      duration,
    });

    expect(variants.visible).toMatchObject({
      transition: {
        duration: ANIMATION_CONFIG.durations[duration],
      },
    });
  });
});

describe("Animation delay boundaries", () => {
  const scenarios = [
    {
      input: -1,
      expected: 0,
    },
    {
      input: 0,
      expected: 0,
    },
    {
      input: 0.5,
      expected: 0.5,
    },
    {
      input: 2,
      expected: 2,
    },
    {
      input: 100,
      expected: ANIMATION_CONFIG.limits.maximumDelay,
    },
    {
      input: Number.NaN,
      expected: 0,
    },
    {
      input: Number.POSITIVE_INFINITY,
      expected: 0,
    },
    {
      input: Number.NEGATIVE_INFINITY,
      expected: 0,
    },
  ];

  it.each(scenarios)("normalizes delay $input to $expected", ({ input, expected }) => {
    const variants = createAnimationVariants({
      delay: input,
    });

    expect(variants.visible).toMatchObject({
      transition: {
        delay: expected,
      },
    });
  });
});

describe("Animation distance boundaries", () => {
  const scenarios = [
    {
      input: -10,
      expected: 0,
    },
    {
      input: 0,
      expected: 0,
    },
    {
      input: 32,
      expected: 32,
    },
    {
      input: 64,
      expected: 64,
    },
    {
      input: 1000,
      expected: ANIMATION_CONFIG.limits.maximumDistance,
    },
    {
      input: Number.NaN,
      expected: ANIMATION_CONFIG.distance.normal,
    },
    {
      input: Number.POSITIVE_INFINITY,
      expected: ANIMATION_CONFIG.distance.normal,
    },
    {
      input: Number.NEGATIVE_INFINITY,
      expected: ANIMATION_CONFIG.distance.normal,
    },
  ];

  it.each(scenarios)("normalizes distance $input to $expected", ({ input, expected }) => {
    const variants = createAnimationVariants({
      preset: "fade-up",

      distance: input,
    });

    expect(variants.hidden).toEqual({
      opacity: 0,
      y: expected,
    });
  });
});

describe("Stagger animation generation", () => {
  it("generates the default stagger configuration", () => {
    expect(createStaggerVariants()).toEqual({
      hidden: {},

      visible: {
        transition: {
          staggerChildren: ANIMATION_CONFIG.stagger.normal,

          delayChildren: 0,
        },
      },
    });
  });

  it("supports custom stagger and initial delay", () => {
    expect(
      createStaggerVariants({
        staggerChildren: 0.12,

        delayChildren: 0.5,
      }),
    ).toMatchObject({
      visible: {
        transition: {
          staggerChildren: 0.12,

          delayChildren: 0.5,
        },
      },
    });
  });

  it("clamps negative stagger values", () => {
    expect(
      createStaggerVariants({
        staggerChildren: -1,

        delayChildren: -1,
      }),
    ).toMatchObject({
      visible: {
        transition: {
          staggerChildren: 0,

          delayChildren: 0,
        },
      },
    });
  });

  it("clamps excessive stagger values", () => {
    expect(
      createStaggerVariants({
        staggerChildren: 100,

        delayChildren: 100,
      }),
    ).toMatchObject({
      visible: {
        transition: {
          staggerChildren: ANIMATION_CONFIG.limits.maximumStagger,

          delayChildren: ANIMATION_CONFIG.limits.maximumDelay,
        },
      },
    });
  });

  it("handles non-finite stagger values", () => {
    expect(
      createStaggerVariants({
        staggerChildren: Number.NaN,

        delayChildren: Number.POSITIVE_INFINITY,
      }),
    ).toMatchObject({
      visible: {
        transition: {
          staggerChildren: ANIMATION_CONFIG.stagger.normal,

          delayChildren: 0,
        },
      },
    });
  });

  it("removes stagger delays under reduced motion", () => {
    expect(
      createStaggerVariants({
        staggerChildren: 0.2,

        delayChildren: 1,

        reducedMotion: true,
      }),
    ).toMatchObject({
      visible: {
        transition: {
          staggerChildren: 0,

          delayChildren: 0,
        },
      },
    });
  });
});

describe("Reusable animation exports", () => {
  const reusableVariants = [
    {
      preset: "fade",
      variants: fadeVariants,
    },
    {
      preset: "fade-up",
      variants: fadeUpVariants,
    },
    {
      preset: "fade-down",
      variants: fadeDownVariants,
    },
    {
      preset: "fade-left",
      variants: fadeLeftVariants,
    },
    {
      preset: "fade-right",
      variants: fadeRightVariants,
    },
    {
      preset: "scale",
      variants: scaleVariants,
    },
  ] as const;

  it.each(reusableVariants)("exports consistent $preset variants", ({ preset, variants }) => {
    expect(variants).toEqual(
      createAnimationVariants({
        preset,
      }),
    );
  });

  it("exports consistent stagger variants", () => {
    expect(staggerVariants).toEqual(createStaggerVariants());
  });

  it("generates independent variant objects", () => {
    const first = createAnimationVariants();

    const second = createAnimationVariants();

    expect(first).toEqual(second);

    expect(first).not.toBe(second);

    expect(first.hidden).not.toBe(second.hidden);
  });
});
