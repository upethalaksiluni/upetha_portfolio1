import {
  NAVIGATION_CONFIG,
} from "@/config/navigation.config";

import {
  isSidebarPreference,
} from "@/lib/utils/navigation";

import type {
  SidebarPreference,
} from "@/types/navigation";

type SidebarListener = () => void;

const listeners = new Set<SidebarListener>();

let memoryPreference: SidebarPreference | undefined;

let storageUnavailable = false;

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getServerSidebarPreference():
  SidebarPreference {
  return NAVIGATION_CONFIG.defaultSidebarPreference;
}

export function getSidebarPreference():
  SidebarPreference {
  if (typeof window === "undefined") {
    return getServerSidebarPreference();
  }

  if (storageUnavailable) {
    return (
      memoryPreference ??
      NAVIGATION_CONFIG.defaultSidebarPreference
    );
  }

  try {
    const storedPreference =
      window.localStorage.getItem(
        NAVIGATION_CONFIG.storageKey,
      );

    if (isSidebarPreference(storedPreference)) {
      return storedPreference;
    }

    return NAVIGATION_CONFIG.defaultSidebarPreference;
  } catch {
    storageUnavailable = true;

    return (
      memoryPreference ??
      NAVIGATION_CONFIG.defaultSidebarPreference
    );
  }
}

export function saveSidebarPreference(
  preference: SidebarPreference,
): void {
  if (!isSidebarPreference(preference)) {
    return;
  }

  if (typeof window === "undefined") {
    return;
  }

  memoryPreference = preference;

  try {
    window.localStorage.setItem(
      NAVIGATION_CONFIG.storageKey,
      preference,
    );

    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }

  notifyListeners();
}

function handleStorageChange(
  event: StorageEvent,
): void {
  if (
    event.key !== NAVIGATION_CONFIG.storageKey &&
    event.key !== null
  ) {
    return;
  }

  storageUnavailable = false;

  memoryPreference = isSidebarPreference(
    event.newValue,
  )
    ? event.newValue
    : undefined;

  notifyListeners();
}

export function subscribeToSidebarPreference(
  listener: SidebarListener,
): () => void {
  listeners.add(listener);

  if (
    typeof window !== "undefined" &&
    listeners.size === 1
  ) {
    window.addEventListener(
      "storage",
      handleStorageChange,
    );
  }

  return () => {
    listeners.delete(listener);

    if (
      typeof window !== "undefined" &&
      listeners.size === 0
    ) {
      window.removeEventListener(
        "storage",
        handleStorageChange,
      );
    }
  };
}
