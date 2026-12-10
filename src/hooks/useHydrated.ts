"use client";

import { useSyncExternalStore } from "react";

/**
 * Hydration readiness does not require an external
 * event subscription.
 */
function subscribe(): () => void {
  return () => {};
}

/**
 * Snapshot used during client rendering.
 */
function getClientSnapshot(): boolean {
  return true;
}

/**
 * Snapshot used during server rendering
 * and initial hydration.
 */
function getServerSnapshot(): boolean {
  return false;
}

/**
 * Reports whether the component has completed
 * its initial client hydration.
 *
 * Server rendering: false
 * Initial hydration snapshot: false
 * Hydrated client rendering: true
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
