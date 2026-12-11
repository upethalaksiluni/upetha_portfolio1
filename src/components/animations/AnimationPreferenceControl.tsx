"use client";

import { useId } from "react";

import { Monitor, Accessibility, Pause } from "lucide-react";

import { useAnimation } from "@/hooks/useAnimation";
import { useHydrated } from "@/hooks/useHydrated";

import type { AnimationPreference } from "@/types/animation";

const OPTIONS = [
  {
    value: "system",
    label: "System",
    description: "Follow device motion preferences.",
    icon: Monitor,
  },
  {
    value: "reduced",
    label: "Reduced",
    description: "Reduce optional movement.",
    icon: Accessibility,
  },
  {
    value: "disabled",
    label: "Disabled",
    description: "Disable optional animations.",
    icon: Pause,
  },
] as const;

interface AnimationPreferenceControlProps {
  readonly className?: string;
}

export default function AnimationPreferenceControl({ className }: AnimationPreferenceControlProps) {
  const descriptionId = useId();

  const isHydrated = useHydrated();

  const { preference, shouldReduceMotion, animationsEnabled, setPreference } = useAnimation();

  const resolvedMotion = !animationsEnabled ? "disabled" : shouldReduceMotion ? "reduced" : "full";

  const statusLabel = {
    full: "Standard motion enabled",
    reduced: "Reduced motion enabled",
    disabled: "Optional animations disabled",
  }[resolvedMotion];

  function handlePreferenceChange(nextPreference: AnimationPreference): void {
    if (!isHydrated) {
      return;
    }

    setPreference(nextPreference);
  }

  return (
    <div
      className={["animation-preference-control", className].filter(Boolean).join(" ")}
      data-hydrated={isHydrated}
      data-motion-preference={preference}
    >
      <fieldset
        className="animation-preference-fieldset"
        disabled={!isHydrated}
        aria-describedby={descriptionId}
        aria-busy={!isHydrated}
      >
        <legend className="animation-preference-legend">Animation preferences</legend>

        <div className="animation-preference-options">
          {OPTIONS.map((option) => {
            const Icon = option.icon;

            const isSelected = preference === option.value;

            return (
              <button
                key={option.value}
                type="button"
                className="animation-preference-option"
                aria-pressed={isSelected}
                data-preference={option.value}
                title={option.description}
                onClick={() => handlePreferenceChange(option.value)}
              >
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />

                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <p id={descriptionId} className="animation-preference-status" role="status">
        <span className="animation-preference-status-dot" aria-hidden="true" />

        {isHydrated ? statusLabel : "Motion preferences initializing"}
      </p>
    </div>
  );
}
