"use client";

import { useEffect, useRef } from "react";

import { ANIMATION_CONFIG } from "@/config/animation.config";

import { useAnimation } from "@/hooks/useAnimation";

import { useHydrated } from "@/hooks/useHydrated";

interface ViewportAnimationOptions {
  readonly threshold?: number;
}

interface DisconnectableObserver {
  disconnect(): void;
}

const REVEAL_ANIMATION_PREFIX = "portfolio-reveal-";

const COMPLETION_BUFFER_MS = 150;

/**
 * Disconnect an observer without interrupting
 * the remaining cleanup operations.
 */
function safelyDisconnect(observer: DisconnectableObserver | null): void {
  try {
    observer?.disconnect();
  } catch {
    // Browser observer cleanup is best-effort.
    // Lifecycle guards prevent stale callbacks.
  }
}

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
  try {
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
  } catch {
    // Complete immediately if animation timing
    // cannot be determined.
    return 0;
  }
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

    if (!canAnimate || typeof IntersectionObserver !== "function") {
      hasCompleted.current = true;

      element.dataset.animationState = "complete";

      return;
    }

    const requestedThreshold = normalizeThreshold(threshold);

    let effectiveThreshold = requestedThreshold;

    try {
      effectiveThreshold = getEffectiveThreshold(element, requestedThreshold);
    } catch {
      hasCompleted.current = true;

      element.dataset.animationState = "complete";

      return;
    }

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

    function disconnectIntersectionObserver(): void {
      const currentObserver = observer;

      observer = null;

      safelyDisconnect(currentObserver);
    }

    function disconnectResizeObserver(): void {
      const currentObserver = resizeObserver;

      resizeObserver = null;

      safelyDisconnect(currentObserver);
    }

    function disconnectObservers(): void {
      disconnectIntersectionObserver();

      disconnectResizeObserver();

      window.removeEventListener("resize", handleResize);
    }

    function removeElementListeners(): void {
      element?.removeEventListener("animationend", handleAnimationCompletion);

      element?.removeEventListener("animationcancel", handleAnimationCompletion);

      element?.removeEventListener("focusin", handleFocus);
    }

    /**
     * Completion must always restore static,
     * accessible content.
     */
    function complete(): void {
      hasCompleted.current = true;

      if (element) {
        element.dataset.animationState = "complete";
      }

      clearCompletionTimer();

      disconnectObservers();

      removeElementListeners();
    }

    function handleAnimationCompletion(event: AnimationEvent): void {
      if (
        disposed ||
        event.target !== element ||
        typeof event.animationName !== "string" ||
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

    /**
     * Create or replace the intersection observer.
     *
     * Failure results in immediate static content.
     */
    function observeElement(): void {
      if (disposed || hasStarted || hasCompleted.current || !element) {
        return;
      }

      disconnectIntersectionObserver();

      try {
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
      } catch {
        complete();
      }
    }

    function handleResize(): void {
      if (disposed || hasStarted || hasCompleted.current || !element) {
        return;
      }

      let nextThreshold: number;

      try {
        nextThreshold = getEffectiveThreshold(element, requestedThreshold);
      } catch {
        complete();

        return;
      }

      if (Math.abs(nextThreshold - effectiveThreshold) < 0.000001) {
        return;
      }

      effectiveThreshold = nextThreshold;

      observeElement();
    }

    function dispose(): void {
      if (disposed) {
        return;
      }

      disposed = true;

      clearCompletionTimer();

      disconnectObservers();

      removeElementListeners();

      if (hasStarted && element) {
        hasCompleted.current = true;

        element.dataset.animationState = "complete";
      }
    }

    element.addEventListener("animationend", handleAnimationCompletion);

    element.addEventListener("animationcancel", handleAnimationCompletion);

    element.addEventListener("focusin", handleFocus);

    if (element.contains(document.activeElement)) {
      complete();

      return dispose;
    }

    observeElement();

    /**
     * Do not register additional resources after
     * intersection observation has failed.
     */
    if (hasCompleted.current || hasStarted) {
      return dispose;
    }

    window.addEventListener("resize", handleResize, {
      passive: true,
    });

    /**
     * ResizeObserver is an optional enhancement.
     *
     * Window resize adaptation remains available
     * if construction or observation fails.
     */
    if (typeof ResizeObserver === "function") {
      try {
        const currentResizeObserver = new ResizeObserver(() => {
          if (disposed || hasCompleted.current || resizeObserver !== currentResizeObserver) {
            return;
          }

          handleResize();
        });

        resizeObserver = currentResizeObserver;

        currentResizeObserver.observe(element);
      } catch {
        disconnectResizeObserver();
      }
    }

    return dispose;
  }, [isHydrated, canAnimate, threshold]);

  return {
    elementRef,
    canAnimate,
  };
}
