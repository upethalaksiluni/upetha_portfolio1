import { ANIMATION_CONFIG, isAnimationPreference } from "@/config/animation.config";

import type { AnimationPreference } from "@/types/animation";

export type ResolvedMotion = "full" | "reduced" | "disabled";

type AnimationListener = () => void;

const listeners = new Set<AnimationListener>();

let activeMediaQuery: MediaQueryList | null = null;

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

export function getServerAnimationPreference(): AnimationPreference {
  return ANIMATION_CONFIG.defaultPreference;
}

export function getServerResolvedMotion(): ResolvedMotion {
  return "reduced";
}

export function getAnimationPreference(): AnimationPreference {
  if (typeof document === "undefined") {
    return getServerAnimationPreference();
  }

  const preference = document.documentElement.getAttribute(ANIMATION_CONFIG.preferenceAttribute);

  return isAnimationPreference(preference) ? preference : ANIMATION_CONFIG.defaultPreference;
}

export function getResolvedMotion(): ResolvedMotion {
  if (typeof window === "undefined") {
    return getServerResolvedMotion();
  }

  return resolveMotion(
    getAnimationPreference(),
    window.matchMedia(ANIMATION_CONFIG.mediaQuery).matches,
  );
}

function notifyListeners(): void {
  for (const listener of Array.from(listeners)) {
    listener();
  }
}

function applyAnimationPreference(preference: AnimationPreference, persist: boolean): void {
  if (typeof window === "undefined") {
    return;
  }

  const motion = resolveMotion(preference, window.matchMedia(ANIMATION_CONFIG.mediaQuery).matches);

  document.documentElement.setAttribute(ANIMATION_CONFIG.preferenceAttribute, preference);

  document.documentElement.setAttribute(ANIMATION_CONFIG.motionAttribute, motion);

  if (persist) {
    try {
      window.localStorage.setItem(ANIMATION_CONFIG.storageKey, preference);
    } catch {
      // Continue without persistent storage.
    }
  }

  window.dispatchEvent(new Event(ANIMATION_CONFIG.changeEvent));
}

export function setAnimationPreference(preference: AnimationPreference): void {
  if (!isAnimationPreference(preference)) {
    return;
  }

  applyAnimationPreference(preference, true);
}

function handleSystemChange(): void {
  applyAnimationPreference(getAnimationPreference(), false);
}

function handleStorageChange(event: StorageEvent): void {
  try {
    if (event.storageArea !== window.localStorage) {
      return;
    }
  } catch {
    return;
  }

  if (event.key !== ANIMATION_CONFIG.storageKey && event.key !== null) {
    return;
  }

  const preference = isAnimationPreference(event.newValue)
    ? event.newValue
    : ANIMATION_CONFIG.defaultPreference;

  applyAnimationPreference(preference, false);
}

function startListening(): void {
  if (typeof window === "undefined" || activeMediaQuery !== null) {
    return;
  }

  activeMediaQuery = window.matchMedia(ANIMATION_CONFIG.mediaQuery);

  window.addEventListener(ANIMATION_CONFIG.changeEvent, notifyListeners);

  window.addEventListener("storage", handleStorageChange);

  activeMediaQuery.addEventListener("change", handleSystemChange);

  const preference = getAnimationPreference();

  const motion = resolveMotion(preference, activeMediaQuery.matches);

  document.documentElement.setAttribute(ANIMATION_CONFIG.preferenceAttribute, preference);

  document.documentElement.setAttribute(ANIMATION_CONFIG.motionAttribute, motion);
}

function stopListening(): void {
  if (typeof window === "undefined" || activeMediaQuery === null) {
    return;
  }

  window.removeEventListener(ANIMATION_CONFIG.changeEvent, notifyListeners);

  window.removeEventListener("storage", handleStorageChange);

  activeMediaQuery.removeEventListener("change", handleSystemChange);

  activeMediaQuery = null;
}

export function subscribeToAnimation(onStoreChange: AnimationListener): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const subscription = (): void => {
    onStoreChange();
  };

  listeners.add(subscription);

  if (listeners.size === 1) {
    startListening();
  }

  return () => {
    listeners.delete(subscription);

    if (listeners.size === 0) {
      stopListening();
    }
  };
}
