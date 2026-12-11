"use client";

import { useEffect, useRef } from "react";

import { ANIMATION_CONFIG } from "@/config/animation.config";
import { useAnimation } from "@/hooks/useAnimation";
import { useHydrated } from "@/hooks/useHydrated";

interface ViewportAnimationOptions {
  readonly threshold?: number;
}

const REVEAL_ANIMATION_PREFIX = "portfolio-reveal-";

const COMPLETION_BUFFER_MS = 150;

function normalizeThreshold(value: number): number {
  if (!Number.isFinite(value)) {
    return ANIMATION_CONFIG.viewport.amount;
  }

  return Math.min(Math.max(value, 0), 1);
}

function getEffectiveThreshold(element: HTMLElement, requestedThreshold: number): number {
  const bounds = element.getBoundingClientRect();

  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;

  const viewportHeight = document.documentElement.clientHeight || window.innerHeight;

  if (bounds.width <= 0 || bounds.height <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return requestedThreshold;
  }

  const maximumVisibleWidth = Math.min(bounds.width, viewportWidth);

  const maximumVisibleHeight = Math.min(bounds.height, viewportHeight);

  const elementArea = bounds.width * bounds.height;

  const maximumVisibleArea = maximumVisibleWidth * maximumVisibleHeight;

  const maximumVisibleRatio = maximumVisibleArea / elementArea;

  return Math.min(requestedThreshold, maximumVisibleRatio * 0.8);
}

function parseCssTime(value: string): number {
  const normalized = value.trim();

  const numericValue = Number.parseFloat(normalized);

  if (!Number.isFinite(numericValue)) {
    return 0;
  }

  if (normalized.endsWith("ms")) {
    return numericValue;
  }

  if (normalized.endsWith("s")) {
    return numericValue * 1000;
  }

  return 0;
}

function getAnimationCompletionTime(element: HTMLElement): number {
  const styles = window.getComputedStyle(element);

  const names = styles.animationName.split(",").map((name) => name.trim());

  const durations = styles.animationDuration.split(",").map(parseCssTime);

  const delays = styles.animationDelay.split(",").map(parseCssTime);

  let maximumTime = 0;

  names.forEach((name, index) => {
    if (!name.startsWith(REVEAL_ANIMATION_PREFIX)) {
      return;
    }

    const duration = durations[index % durations.length] ?? 0;

    const delay = delays[index % delays.length] ?? 0;

    maximumTime = Math.max(maximumTime, duration + delay);
  });

  return Math.max(maximumTime, 0);
}

export function useViewportAnimation<T extends HTMLElement = HTMLDivElement>({
  threshold = ANIMATION_CONFIG.viewport.amount,
}: ViewportAnimationOptions = {}) {
  const elementRef = useRef<T>(null);

  const hasCompleted = useRef(false);

  const isHydrated = useHydrated();

  const { animationsEnabled, shouldReduceMotion } = useAnimation();

  const canAnimate = isHydrated && animationsEnabled && !shouldReduceMotion;

  useEffect(() => {
    const element = elementRef.current;

    if (!element || !isHydrated) {
      return;
    }

    if (hasCompleted.current) {
      element.dataset.animationState = "complete";

      return;
    }

    if (!canAnimate) {
      hasCompleted.current = true;

      element.dataset.animationState = "complete";

      return;
    }

    if (typeof IntersectionObserver === "undefined") {
      hasCompleted.current = true;

      element.dataset.animationState = "complete";

      return;
    }

    const requestedThreshold = normalizeThreshold(threshold);

    let effectiveThreshold = getEffectiveThreshold(element, requestedThreshold);

    let disposed = false;

    let hasStarted = false;

    let observer: IntersectionObserver | null = null;

    let resizeObserver: ResizeObserver | null = null;

    let completionTimer: number | null = null;

    function clearCompletionTimer(): void {
      if (completionTimer !== null) {
        window.clearTimeout(completionTimer);

        completionTimer = null;
      }
    }

    function disconnectObservers(): void {
      observer?.disconnect();

      observer = null;

      resizeObserver?.disconnect();

      resizeObserver = null;

      window.removeEventListener("resize", handleResize);
    }

    function removeElementListeners(): void {
      element?.removeEventListener("animationend", handleAnimationCompletion);

      element?.removeEventListener("animationcancel", handleAnimationCompletion);

      element?.removeEventListener("focusin", handleFocus);
    }

    function complete(): void {
      hasCompleted.current = true;

      clearCompletionTimer();

      disconnectObservers();

      removeElementListeners();

      if (element) {
        element.dataset.animationState = "complete";
      }
    }

    function handleAnimationCompletion(event: AnimationEvent): void {
      if (
        disposed ||
        event.target !== element ||
        !event.animationName.startsWith(REVEAL_ANIMATION_PREFIX)
      ) {
        return;
      }

      complete();
    }

    function handleFocus(): void {
      if (!disposed) {
        complete();
      }
    }

    function activate(): void {
      if (disposed || hasStarted || hasCompleted.current || !element) {
        return;
      }

      if (document.documentElement.dataset.motion !== "full") {
        complete();

        return;
      }

      if (element.contains(document.activeElement)) {
        complete();

        return;
      }

      hasStarted = true;

      disconnectObservers();

      element.dataset.animationState = "active";

      const completionTime = getAnimationCompletionTime(element);

      if (completionTime <= 0) {
        complete();

        return;
      }

      completionTimer = window.setTimeout(() => {
        if (!disposed) {
          complete();
        }
      }, completionTime + COMPLETION_BUFFER_MS);
    }

    function observeElement(): void {
      if (disposed || hasStarted || hasCompleted.current || !element) {
        return;
      }

      observer?.disconnect();

      const currentObserver = new IntersectionObserver(
        (entries) => {
          if (disposed || hasStarted || hasCompleted.current || observer !== currentObserver) {
            return;
          }

          for (const entry of entries) {
            if (
              entry.target !== element ||
              !entry.isIntersecting ||
              entry.intersectionRatio < effectiveThreshold
            ) {
              continue;
            }

            activate();

            break;
          }
        },
        {
          threshold: effectiveThreshold,
        },
      );

      observer = currentObserver;

      currentObserver.observe(element);
    }

    function handleResize(): void {
      if (disposed || hasStarted || hasCompleted.current || !element) {
        return;
      }

      const nextThreshold = getEffectiveThreshold(element, requestedThreshold);

      if (Math.abs(nextThreshold - effectiveThreshold) < 0.000001) {
        return;
      }

      effectiveThreshold = nextThreshold;

      observeElement();
    }

    element.addEventListener("animationend", handleAnimationCompletion);

    element.addEventListener("animationcancel", handleAnimationCompletion);

    element.addEventListener("focusin", handleFocus);

    if (element.contains(document.activeElement)) {
      complete();

      return;
    }

    observeElement();

    window.addEventListener("resize", handleResize, {
      passive: true,
    });

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(handleResize);

      resizeObserver.observe(element);
    }

    return () => {
      disposed = true;

      clearCompletionTimer();

      disconnectObservers();

      removeElementListeners();

      if (hasStarted) {
        hasCompleted.current = true;

        element.dataset.animationState = "complete";
      }
    };
  }, [isHydrated, canAnimate, threshold]);

  return {
    elementRef,
    canAnimate,
  };
}
