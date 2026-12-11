"use client";

import { useContext } from "react";

import type { ReactNode } from "react";

import Reveal from "@/components/animations/Reveal";

import { StaggerContext } from "@/components/animations/StaggerContainer";

import { ANIMATION_CONFIG } from "@/config/animation.config";

import type { AnimationDuration, AnimationPreset } from "@/types/animation";

export interface StaggerItemProps {
  readonly children: ReactNode;

  readonly className?: string;

  readonly preset?: AnimationPreset;

  readonly duration?: AnimationDuration;

  readonly distance?: number;
}

export default function StaggerItem({
  children,
  className,
  preset = ANIMATION_CONFIG.defaultPreset,
  duration = ANIMATION_CONFIG.defaultDuration,
  distance = ANIMATION_CONFIG.distance.normal,
}: StaggerItemProps) {
  const { delay } = useContext(StaggerContext);

  return (
    <div className={className} data-animation-component="stagger-item" data-stagger-delay={delay}>
      <Reveal preset={preset} duration={duration} distance={distance} delay={delay}>
        {children}
      </Reveal>
    </div>
  );
}
