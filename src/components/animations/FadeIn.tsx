"use client";

import Reveal from "@/components/animations/Reveal";

import type { RevealProps } from "@/components/animations/Reveal";

export type FadeInProps = Omit<RevealProps, "preset" | "distance">;

export default function FadeIn({
  children,
  className,
  duration,
  delay,
  decorative = false,
}: FadeInProps) {
  return (
    <Reveal
      className={className}
      preset="fade"
      duration={duration}
      delay={delay}
      decorative={decorative}
    >
      {children}
    </Reveal>
  );
}
