import { NAVIGATION_CONFIG } from "@/config/navigation.config";

import { isSidebarPreference } from "@/lib/utils/navigation";

import type { SidebarPreference } from "@/types/navigation";

type SidebarListener = () => void;

type Cleanup = () => void;

const listeners = new Set<SidebarListener>();

const lifecycleCleanups = new Map<string, Cleanup>();

let memoryPreference: SidebarPreference = NAVIGATION_CONFIG.defaultSidebarPreference;

let hasPendingPreference = false;

/**
 * Notify active subscriptions using a stable notification
 * snapshot.
 */
function notifyListeners(): void {
  for (const listener of [...listeners]) {
    if (listeners.has(listener)) {
      listener();
    }
  }
}

/**
 * Update the cached preference outside snapshot evaluation.
 */
function updateMemoryPreference(preference: SidebarPreference): void {
  if (memoryPreference === preference) {
    return;
  }

  memoryPreference = preference;

  notifyListeners();
}

/**
 * Deterministic server snapshot.
 */
export function getServerSidebarPreference(): SidebarPreference {
  return NAVIGATION_CONFIG.defaultSidebarPreference;
}

/**
 * Pure client snapshot.
 *
 * This function performs no storage access, persistence,
 * listener registration or shared-state mutation.
 */
export function getSidebarPreference(): SidebarPreference {
  if (typeof window === "undefined") {
    return getServerSidebarPreference();
  }

  return memoryPreference;
}

/**
 * Attempt to persist the latest pending local preference.
 *
 * Failed persistence must not discard the pending value.
 */
function persistPendingPreference(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  if (!hasPendingPreference) {
    return true;
  }

  try {
    window.localStorage.setItem(NAVIGATION_CONFIG.storageKey, memoryPreference);

    hasPendingPreference = false;

    return true;
  } catch {
    return false;
  }
}

/**
 * Explicit storage recovery operation.
 *
 * Pending local changes take precedence over stale
 * persisted values.
 *
 * This function must not be called during rendering or
 * snapshot evaluation.
 */
export function refreshSidebarPreference(): void {
  if (typeof window === "undefined") {
    return;
  }

  if (hasPendingPreference) {
    persistPendingPreference();

    return;
  }

  try {
    const storedPreference = window.localStorage.getItem(NAVIGATION_CONFIG.storageKey);

    const nextPreference = isSidebarPreference(storedPreference)
      ? storedPreference
      : NAVIGATION_CONFIG.defaultSidebarPreference;

    updateMemoryPreference(nextPreference);
  } catch {
    // Preserve the last known preference.
  }
}

/**
 * Save a valid local preference.
 *
 * Memory remains authoritative while persistence is
 * temporarily unavailable.
 */
export function saveSidebarPreference(preference: SidebarPreference): void {
  if (typeof window === "undefined") {
    return;
  }

  if (!isSidebarPreference(preference)) {
    return;
  }

  memoryPreference = preference;

  hasPendingPreference = true;

  persistPendingPreference();

  notifyListeners();
}

/**
 * Accept events originating from localStorage only.
 */
function isLocalStorageEvent(event: StorageEvent): boolean {
  try {
    return event.storageArea !== null && event.storageArea === window.localStorage;
  } catch {
    return false;
  }
}

/**
 * Synchronize genuine cross-document storage changes.
 */
function handleStorageChange(event: StorageEvent): void {
  if (!isLocalStorageEvent(event)) {
    return;
  }

  if (event.key !== null && event.key !== NAVIGATION_CONFIG.storageKey) {
    return;
  }

  if (hasPendingPreference) {
    // Preserve the latest unsaved local preference.
    // Recovery occurs through explicit lifecycle events.
    return;
  }

  const nextPreference =
    event.key !== null && isSidebarPreference(event.newValue)
      ? event.newValue
      : NAVIGATION_CONFIG.defaultSidebarPreference;

  updateMemoryPreference(nextPreference);
}

/**
 * Retry storage synchronization when the window
 * becomes active.
 */
function handleWindowFocus(): void {
  refreshSidebarPreference();
}

/**
 * Retry synchronization when the document becomes visible.
 */
function handleVisibilityChange(): void {
  if (document.visibilityState === "visible") {
    refreshSidebarPreference();
  }
}

/**
 * Register an independent lifecycle listener.
 *
 * Logical cleanup remains effective even when physical
 * browser listener removal fails.
 */
function registerLifecycleListener(
  key: string,
  target: EventTarget,
  eventName: string,
  callback: EventListener,
): void {
  if (lifecycleCleanups.has(key)) {
    return;
  }

  let active = true;

  const listener: EventListener = (event) => {
    if (!active || listeners.size === 0) {
      return;
    }

    callback(event);
  };

  try {
    target.addEventListener(eventName, listener);

    lifecycleCleanups.set(key, () => {
      if (!active) {
        return;
      }

      active = false;

      try {
        target.removeEventListener(eventName, listener);
      } catch {
        // The stale callback remains logically inactive.
      }
    });
  } catch {
    active = false;

    try {
      target.removeEventListener(eventName, listener);
    } catch {
      // Partial registration remains logically inactive.
    }
  }
}

/**
 * Initialize or retry independent lifecycle registrations.
 */
function startLifecycle(): void {
  if (typeof window === "undefined") {
    return;
  }

  registerLifecycleListener("storage", window, "storage", (event) => {
    handleStorageChange(event as StorageEvent);
  });

  registerLifecycleListener("focus", window, "focus", handleWindowFocus);

  if (typeof document !== "undefined") {
    registerLifecycleListener("visibility", document, "visibilitychange", handleVisibilityChange);
  }
}

/**
 * Independently clean up all registered lifecycle events.
 */
function stopLifecycle(): void {
  const cleanups = [...lifecycleCleanups.values()];

  lifecycleCleanups.clear();

  for (const cleanup of cleanups) {
    try {
      cleanup();
    } catch {
      // Continue cleaning up the remaining listeners.
    }
  }
}

/**
 * Subscribe to sidebar preference changes.
 *
 * Each subscription has an independent identity even
 * when the same callback is registered more than once.
 */
export function subscribeToSidebarPreference(onStoreChange: SidebarListener): Cleanup {
  if (typeof window === "undefined") {
    return () => {};
  }

  let active = true;

  const subscription = (): void => {
    if (active) {
      onStoreChange();
    }
  };

  listeners.add(subscription);

  startLifecycle();

  refreshSidebarPreference();

  return () => {
    if (!active) {
      return;
    }

    active = false;

    listeners.delete(subscription);

    if (listeners.size === 0) {
      stopLifecycle();
    }
  };
}
