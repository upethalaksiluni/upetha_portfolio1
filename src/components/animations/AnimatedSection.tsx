import type { ReactNode } from "react";

import Reveal from "@/components/animations/Reveal";

import type { AnimationDuration, AnimationPreset } from "@/types/animation";

export interface AnimatedSectionProps {
  readonly id: string;

  readonly labelledBy: string;

  readonly children: ReactNode;

  readonly className?: string;

  readonly contentClassName?: string;

  readonly preset?: AnimationPreset;

  readonly duration?: AnimationDuration;

  readonly animate?: boolean;
}

export default function AnimatedSection({
  id,
  labelledBy,
  children,
  className,
  contentClassName,
  preset = "fade-up",
  duration = "enter",
  animate = true,
}: AnimatedSectionProps) {
  const sectionClasses = ["portfolio-section", className].filter(Boolean).join(" ");

  const contentClasses = ["portfolio-section-content", contentClassName].filter(Boolean).join(" ");

  return (
    <section
      id={id}
      className={sectionClasses}
      aria-labelledby={labelledBy}
      data-portfolio-section={id}
    >
      {animate ? (
        <Reveal className={contentClasses} preset={preset} duration={duration}>
          {children}
        </Reveal>
      ) : (
        <div className={contentClasses}>{children}</div>
      )}
    </section>
  );
}
