"use client";

import type { ReactNode } from "react";

import { motion } from "motion/react";

import { ANIMATION_CONFIG } from "@/config/animation.config";

import { useAnimation } from "@/hooks/useAnimation";
import { useHydrated } from "@/hooks/useHydrated";

export interface AnimatedCardProps {
  readonly children: ReactNode;

  readonly className?: string;

  readonly interactive?: boolean;
}

export default function AnimatedCard({
  children,
  className,
  interactive = true,
}: AnimatedCardProps) {
  const isHydrated = useHydrated();

  const { animationsEnabled, shouldReduceMotion } = useAnimation();

  const canAnimate = isHydrated && interactive && animationsEnabled && !shouldReduceMotion;

  return (
    <motion.div
      className={className}
      data-animation-component="card"
      data-animation-enabled={canAnimate}
      initial={false}
      animate={{
        y: 0,
        scale: 1,
      }}
      whileHover={
        canAnimate
          ? {
              y: -ANIMATION_CONFIG.distance.small / 2,
              scale: ANIMATION_CONFIG.scale.hover,
            }
          : undefined
      }
      transition={{
        duration: canAnimate ? ANIMATION_CONFIG.durations.normal : 0,

        ease: ANIMATION_CONFIG.easings.standard,
      }}
    >
      {children}
    </motion.div>
  );
}
