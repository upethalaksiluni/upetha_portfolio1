import { ANIMATION_CONFIG, isAnimationPreference } from "@/config/animation.config";

import {
  getBrowserMediaQuery,
  readMediaQueryMatches,
  matchesBrowserMediaQuery,
  subscribeToMediaQuery,
  type MediaQueryCleanup,
} from "@/lib/utils/browser-media-query";

import type { AnimationPreference } from "@/types/animation";

export type ResolvedMotion = "full" | "reduced" | "disabled";

type AnimationListener = () => void;

type ListenerCleanup = () => void;

const listeners = new Set<AnimationListener>();

let isListening = false;

let mediaQueryCleanup: MediaQueryCleanup | null = null;

let preferenceEventCleanup: ListenerCleanup | null = null;

let storageEventCleanup: ListenerCleanup | null = null;

/**
 * Resolve the effective motion policy.
 *
 * Explicitly disabled motion always takes precedence.
 * Explicit reduced motion takes precedence over the
 * operating system's motion preference.
 */
export function resolveMotion(
  preference: AnimationPreference,
  systemReduced: boolean,
): ResolvedMotion {
  if (preference === "disabled") {
    return "disabled";
  }

  if (preference === "reduced" || systemReduced) {
    return "reduced";
  }

  return "full";
}

/**
 * Resolve the system motion preference through the
 * shared browser media-query utility.
 *
 * Reduced motion is the conservative fallback when
 * browser capabilities are unavailable or malformed.
 */
function getSystemReducedMotion(): boolean {
  return matchesBrowserMediaQuery(ANIMATION_CONFIG.mediaQuery, true);
}

/**
 * Return the deterministic server preference.
 */
export function getServerAnimationPreference(): AnimationPreference {
  return ANIMATION_CONFIG.defaultPreference;
}

/**
 * Return the deterministic server motion policy.
 */
export function getServerResolvedMotion(): ResolvedMotion {
  return "reduced";
}

/**
 * Read the current document animation preference.
 */
export function getAnimationPreference(): AnimationPreference {
  if (typeof document === "undefined") {
    return getServerAnimationPreference();
  }

  const preference = document.documentElement.getAttribute(ANIMATION_CONFIG.preferenceAttribute);

  return isAnimationPreference(preference) ? preference : ANIMATION_CONFIG.defaultPreference;
}

/**
 * Resolve the current effective motion policy.
 */
export function getResolvedMotion(): ResolvedMotion {
  if (typeof window === "undefined") {
    return getServerResolvedMotion();
  }

  return resolveMotion(getAnimationPreference(), getSystemReducedMotion());
}

/**
 * Notify currently active subscriptions.
 *
 * Subscribers removed during notification must not
 * receive additional callbacks from that cycle.
 */
function notifyListeners(): void {
  if (!isListening) {
    return;
  }

  for (const listener of Array.from(listeners)) {
    if (listeners.has(listener)) {
      listener();
    }
  }
}

/**
 * Synchronize document attributes with the effective
 * animation preference and motion policy.
 */
function synchronizeDocument(preference: AnimationPreference, systemReduced: boolean): void {
  if (typeof document === "undefined") {
    return;
  }

  const motion = resolveMotion(preference, systemReduced);

  document.documentElement.setAttribute(ANIMATION_CONFIG.preferenceAttribute, preference);

  document.documentElement.setAttribute(ANIMATION_CONFIG.motionAttribute, motion);
}

/**
 * Apply an animation preference.
 *
 * Persistent storage is optional. Storage failures
 * must not prevent the current document from updating.
 */
function applyAnimationPreference(preference: AnimationPreference, persist: boolean): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  synchronizeDocument(preference, getSystemReducedMotion());

  if (persist) {
    try {
      window.localStorage.setItem(ANIMATION_CONFIG.storageKey, preference);
    } catch {
      // Continue without persistent storage.
    }
  }

  window.dispatchEvent(new Event(ANIMATION_CONFIG.changeEvent));
}

/**
 * Apply a validated user animation preference.
 */
export function setAnimationPreference(preference: AnimationPreference): void {
  if (!isAnimationPreference(preference)) {
    return;
  }

  applyAnimationPreference(preference, true);
}

/**
 * Synchronize the document after an operating system
 * motion preference change.
 */
function handleSystemChange(): void {
  if (!isListening) {
    return;
  }

  applyAnimationPreference(getAnimationPreference(), false);
}

/**
 * Synchronize preferences originating from another
 * document using the same localStorage area.
 */
function handleStorageChange(event: StorageEvent): void {
  if (!isListening) {
    return;
  }

  try {
    if (event.storageArea === null || event.storageArea !== window.localStorage) {
      return;
    }
  } catch {
    return;
  }

  if (event.key !== ANIMATION_CONFIG.storageKey && event.key !== null) {
    return;
  }

  const preference =
    event.key !== null && isAnimationPreference(event.newValue)
      ? event.newValue
      : ANIMATION_CONFIG.defaultPreference;

  applyAnimationPreference(preference, false);
}

/**
 * Register a window event listener with an independent
 * lifecycle guard.
 *
 * A callback that cannot be physically removed remains
 * logically inactive, including after a future remount.
 */
function subscribeToWindowEvent<TEvent extends Event>(
  eventName: string,
  onEvent: (event: TEvent) => void,
): ListenerCleanup {
  if (typeof window === "undefined") {
    return () => {};
  }

  let active = true;

  const listener: EventListener = (event): void => {
    if (active && isListening) {
      onEvent(event as TEvent);
    }
  };

  try {
    window.addEventListener(eventName, listener);
  } catch (error) {
    active = false;

    try {
      window.removeEventListener(eventName, listener);
    } catch {
      // A partially registered callback is inactive.
    }

    throw error;
  }

  return () => {
    if (!active) {
      return;
    }

    active = false;

    try {
      window.removeEventListener(eventName, listener);
    } catch {
      // Logical cleanup remains effective.
    }
  };
}

/**
 * Start the shared browser subscription lifecycle.
 *
 * All animation subscribers share one preference
 * event listener, one storage listener and one
 * media-query subscription.
 */
function startListening(): void {
  if (typeof window === "undefined" || isListening) {
    return;
  }

  isListening = true;

  preferenceEventCleanup = subscribeToWindowEvent<Event>(
    ANIMATION_CONFIG.changeEvent,
    notifyListeners,
  );

  storageEventCleanup = subscribeToWindowEvent<StorageEvent>("storage", handleStorageChange);

  const mediaQuery = getBrowserMediaQuery(ANIMATION_CONFIG.mediaQuery);

  mediaQueryCleanup = subscribeToMediaQuery(mediaQuery, handleSystemChange);

  synchronizeDocument(getAnimationPreference(), readMediaQueryMatches(mediaQuery, true));
}

/**
 * Release all shared subscription resources.
 *
 * Reset internal references before cleanup so failed
 * browser operations cannot retain active lifecycle
 * state or prevent later subscription recovery.
 */
function stopListening(): void {
  if (!isListening) {
    return;
  }

  isListening = false;

  const cleanups = [preferenceEventCleanup, storageEventCleanup, mediaQueryCleanup];

  preferenceEventCleanup = null;

  storageEventCleanup = null;

  mediaQueryCleanup = null;

  for (const cleanup of cleanups) {
    try {
      cleanup?.();
    } catch {
      // Continue releasing independent resources.
    }
  }
}

/**
 * Subscribe to animation store changes.
 *
 * Each registration has its own callback wrapper.
 * Repeated subscriptions using the same callback
 * therefore have independent cleanup lifecycles.
 */
export function subscribeToAnimation(onStoreChange: AnimationListener): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let subscribed = true;

  const subscription = (): void => {
    if (subscribed) {
      onStoreChange();
    }
  };

  listeners.add(subscription);

  if (listeners.size === 1) {
    try {
      startListening();
    } catch (error) {
      subscribed = false;

      listeners.delete(subscription);

      stopListening();

      throw error;
    }
  }

  return () => {
    if (!subscribed) {
      return;
    }

    subscribed = false;

    listeners.delete(subscription);

    if (listeners.size === 0) {
      stopListening();
    }
  };
}
