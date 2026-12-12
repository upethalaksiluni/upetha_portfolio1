// @vitest-environment jsdom

import { StrictMode, useContext } from "react";

import { act, cleanup, render } from "@testing-library/react";

import { hydrateRoot, type Root } from "react-dom/client";

import { renderToString } from "react-dom/server";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NAVIGATION_CONFIG } from "@/config/navigation.config";

type StorageModule = typeof import("@/lib/utils/sidebar-storage");

type ProviderModule = typeof import("@/components/providers/NavigationProvider");

type Cleanup = () => void;

const STORAGE_KEY = NAVIGATION_CONFIG.storageKey;

let storage: StorageModule;

let provider: ProviderModule;

let subscriptions: Cleanup[];

let browserCleanups: Cleanup[];

let hydratedRoots: Root[];

function unavailable(): never {
  throw new Error("Simulated browser API failure");
}

function subscribe(listener = vi.fn()) {
  const unsubscribe = storage.subscribeToSidebarPreference(listener);

  subscriptions.push(unsubscribe);

  return {
    listener,
    unsubscribe,
  };
}

function dispatchStorageEvent(key: string | null, newValue: string | null): void {
  act(() => {
    window.dispatchEvent(
      new StorageEvent("storage", {
        key,
        newValue,
        storageArea: window.localStorage,
      }),
    );
  });
}

function dispatchFocus(): void {
  act(() => {
    window.dispatchEvent(new Event("focus"));
  });
}

function dispatchVisibility(): void {
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

function setVisibility(value: DocumentVisibilityState): void {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(value);
}

function Consumer({ id }: { readonly id: string }) {
  const context = useContext(provider.NavigationContext);

  if (!context) {
    throw new Error("Navigation context is unavailable.");
  }

  return <output data-testid={id}>{context.sidebarPreference}</output>;
}

function createPendingPreference(preference: "expanded" | "collapsed" = "collapsed"): void {
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(unavailable);

  storage.saveSidebarPreference(preference);

  expect(write).toHaveBeenCalledWith(STORAGE_KEY, preference);

  write.mockRestore();
}

function captureNativeListeners(target: EventTarget) {
  const originalAdd = target.addEventListener.bind(target);

  const originalRemove = target.removeEventListener.bind(target);

  const add = vi.spyOn(target, "addEventListener").mockImplementation((type, listener, options) => {
    originalAdd(type, listener, options);

    browserCleanups.push(() => {
      originalRemove(type, listener, options);
    });
  });

  return add;
}

beforeEach(async () => {
  vi.resetModules();

  window.localStorage.clear();

  window.sessionStorage.clear();

  subscriptions = [];

  browserCleanups = [];

  hydratedRoots = [];

  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      media: NAVIGATION_CONFIG.desktopMediaQuery,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    })),
  );

  storage = await import("@/lib/utils/sidebar-storage");

  provider = await import("@/components/providers/NavigationProvider");
});

afterEach(() => {
  const errors: unknown[] = [];

  function dispose(callback: Cleanup): void {
    try {
      callback();
    } catch (error) {
      errors.push(error);
    }
  }

  for (const root of hydratedRoots.splice(0)) {
    dispose(() => {
      act(() => {
        root.unmount();
      });
    });
  }

  dispose(cleanup);

  for (const unsubscribe of subscriptions.splice(0)) {
    dispose(unsubscribe);
  }

  for (const remove of browserCleanups.splice(0)) {
    dispose(remove);
  }

  vi.restoreAllMocks();

  vi.unstubAllGlobals();

  window.localStorage.clear();

  window.sessionStorage.clear();

  expect(errors).toEqual([]);
});

describe("Sidebar snapshot purity", () => {
  it("SSP001 returns a deterministic initial snapshot", () => {
    expect(storage.getSidebarPreference()).toBe(NAVIGATION_CONFIG.defaultSidebarPreference);
  });

  it("SSP002 performs zero storage reads during snapshot retrieval", () => {
    const read = vi.spyOn(Storage.prototype, "getItem");

    storage.getSidebarPreference();

    storage.getSidebarPreference();

    expect(read).not.toHaveBeenCalled();
  });

  it("SSP003 performs zero storage writes during snapshot retrieval", () => {
    createPendingPreference();

    const write = vi.spyOn(Storage.prototype, "setItem");

    storage.getSidebarPreference();

    storage.getSidebarPreference();

    expect(write).not.toHaveBeenCalled();
  });

  it("SSP004 does not access the localStorage getter during snapshots", () => {
    const access = vi.spyOn(window, "localStorage", "get").mockImplementation(unavailable);

    expect(storage.getSidebarPreference()).toBe("expanded");

    expect(access).not.toHaveBeenCalled();
  });

  it("SSP005 returns stable snapshots without synchronization", () => {
    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    const snapshots = Array.from({ length: 20 }, () => storage.getSidebarPreference());

    expect(snapshots).toEqual(Array(20).fill("expanded"));
  });

  it("SSP006 preserves pending preferences across repeated snapshots", () => {
    createPendingPreference();

    for (let index = 0; index < 20; index += 1) {
      expect(storage.getSidebarPreference()).toBe("collapsed");
    }

    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe("Sidebar storage synchronization and recovery", () => {
  it("SSP007 explicitly initializes the persisted preference", () => {
    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    storage.refreshSidebarPreference();

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("SSP008 rejects invalid persisted preferences during refresh", () => {
    storage.saveSidebarPreference("collapsed");

    window.localStorage.setItem(STORAGE_KEY, "invalid");

    storage.refreshSidebarPreference();

    expect(storage.getSidebarPreference()).toBe("expanded");
  });

  it("SSP009 preserves cached preference when reads fail", () => {
    storage.saveSidebarPreference("collapsed");

    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(unavailable);

    storage.refreshSidebarPreference();

    expect(read).toHaveBeenCalledWith(STORAGE_KEY);

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("SSP010 updates cached preference after read recovery", () => {
    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(unavailable);

    storage.refreshSidebarPreference();

    expect(read).toHaveBeenCalled();

    expect(storage.getSidebarPreference()).toBe("expanded");

    read.mockRestore();

    storage.refreshSidebarPreference();

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("SSP011 preserves pending preference during repeated write failures", () => {
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(unavailable);

    storage.saveSidebarPreference("collapsed");

    storage.refreshSidebarPreference();

    storage.refreshSidebarPreference();

    expect(write).toHaveBeenCalledTimes(3);

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("SSP012 explicitly persists a pending preference after recovery", () => {
    createPendingPreference();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

    storage.refreshSidebarPreference();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("collapsed");
  });

  it("SSP013 persists only the latest pending preference", () => {
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(unavailable);

    storage.saveSidebarPreference("collapsed");

    storage.saveSidebarPreference("expanded");

    write.mockRestore();

    const recoveredWrite = vi.spyOn(Storage.prototype, "setItem");

    storage.refreshSidebarPreference();

    expect(recoveredWrite).toHaveBeenCalledTimes(1);

    expect(recoveredWrite).toHaveBeenCalledWith(STORAGE_KEY, "expanded");

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("expanded");
  });

  it("SSP014 preserves pending local changes against external events", () => {
    subscribe();

    createPendingPreference();

    window.localStorage.setItem(STORAGE_KEY, "expanded");

    dispatchStorageEvent(STORAGE_KEY, "expanded");

    expect(storage.getSidebarPreference()).toBe("collapsed");

    storage.refreshSidebarPreference();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("collapsed");
  });
});

describe("Sidebar recovery lifecycle", () => {
  it("SSP015 retries pending persistence on window focus", () => {
    subscribe();

    createPendingPreference();

    dispatchFocus();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("collapsed");
  });

  it("SSP016 retries pending persistence when the document becomes visible", () => {
    subscribe();

    createPendingPreference();

    setVisibility("visible");

    dispatchVisibility();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("collapsed");
  });

  it("SSP017 does not retry persistence while the document is hidden", () => {
    subscribe();

    createPendingPreference();

    setVisibility("hidden");

    const write = vi.spyOn(Storage.prototype, "setItem");

    dispatchVisibility();

    expect(write).not.toHaveBeenCalled();

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("SSP018 does not notify subscribers when refresh leaves state unchanged", () => {
    const subscription = subscribe();

    subscription.listener.mockClear();

    storage.refreshSidebarPreference();

    expect(subscription.listener).not.toHaveBeenCalled();
  });

  it("SSP019 notifies active subscribers when refresh changes state", () => {
    const subscription = subscribe();

    subscription.listener.mockClear();

    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    storage.refreshSidebarPreference();

    expect(subscription.listener).toHaveBeenCalledTimes(1);

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("SSP020 shares native lifecycle listeners across subscriptions", () => {
    const windowAdd = captureNativeListeners(window);

    const documentAdd = captureNativeListeners(document);

    subscribe();

    subscribe();

    expect(windowAdd.mock.calls.filter(([type]) => type === "storage")).toHaveLength(1);

    expect(windowAdd.mock.calls.filter(([type]) => type === "focus")).toHaveLength(1);

    expect(documentAdd.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(1);
  });

  it("SSP021 removes lifecycle listeners only after the final unsubscribe", () => {
    const windowRemove = vi.spyOn(window, "removeEventListener");

    const documentRemove = vi.spyOn(document, "removeEventListener");

    const first = subscribe();

    const second = subscribe();

    first.unsubscribe();

    expect(windowRemove.mock.calls.filter(([type]) => type === "storage")).toHaveLength(0);

    second.unsubscribe();

    expect(windowRemove.mock.calls.filter(([type]) => type === "storage")).toHaveLength(1);

    expect(windowRemove.mock.calls.filter(([type]) => type === "focus")).toHaveLength(1);

    expect(documentRemove.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(
      1,
    );
  });

  it("SSP022 isolates storage listener registration failure", () => {
    const originalAdd = window.addEventListener.bind(window);

    vi.spyOn(window, "addEventListener").mockImplementation((type, listener, options) => {
      if (type === "storage") {
        unavailable();
      }

      originalAdd(type, listener, options);
    });

    expect(() => subscribe()).not.toThrow();

    createPendingPreference();

    dispatchFocus();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("collapsed");
  });

  it("SSP023 isolates focus listener registration failure", () => {
    const originalAdd = window.addEventListener.bind(window);

    vi.spyOn(window, "addEventListener").mockImplementation((type, listener, options) => {
      if (type === "focus") {
        unavailable();
      }

      originalAdd(type, listener, options);
    });

    expect(() => subscribe()).not.toThrow();

    createPendingPreference();

    setVisibility("visible");

    dispatchVisibility();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("collapsed");
  });

  it("SSP024 isolates visibility listener registration failure", () => {
    const originalAdd = document.addEventListener.bind(document);

    vi.spyOn(document, "addEventListener").mockImplementation((type, listener, options) => {
      if (type === "visibilitychange") {
        unavailable();
      }

      originalAdd(type, listener, options);
    });

    expect(() => subscribe()).not.toThrow();

    createPendingPreference();

    dispatchFocus();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("collapsed");
  });

  it("SSP025 continues independent cleanup after listener removal failure", () => {
    captureNativeListeners(window);

    const originalRemove = window.removeEventListener.bind(window);

    const windowRemove = vi
      .spyOn(window, "removeEventListener")
      .mockImplementation((type, listener, options) => {
        if (type === "storage") {
          unavailable();
        }

        originalRemove(type, listener, options);
      });

    const documentRemove = vi.spyOn(document, "removeEventListener");

    const subscription = subscribe();

    expect(subscription.unsubscribe).not.toThrow();

    expect(windowRemove.mock.calls.filter(([type]) => type === "focus")).toHaveLength(1);

    expect(documentRemove.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(
      1,
    );
  });

  it("SSP026 prevents stale callbacks from affecting a new lifecycle", () => {
    const add = captureNativeListeners(window);

    const first = subscribe();

    const registration = add.mock.calls.find(([type]) => type === "storage");

    expect(registration).toBeDefined();

    const staleListener = registration?.[1];

    const originalRemove = window.removeEventListener.bind(window);

    vi.spyOn(window, "removeEventListener").mockImplementation((type, listener, options) => {
      if (type === "storage") {
        unavailable();
      }

      originalRemove(type, listener, options);
    });

    first.unsubscribe();

    const second = subscribe();

    second.listener.mockClear();

    expect(typeof staleListener).toBe("function");

    if (typeof staleListener !== "function") {
      throw new Error("Expected a captured storage callback.");
    }

    staleListener(
      new StorageEvent("storage", {
        key: STORAGE_KEY,
        newValue: "collapsed",
        storageArea: window.localStorage,
      }),
    );

    expect(storage.getSidebarPreference()).toBe("expanded");

    expect(second.listener).not.toHaveBeenCalled();
  });
});

describe("Sidebar provider integration", () => {
  it("SSP027 maintains balanced lifecycle subscriptions in StrictMode", () => {
    const add = captureNativeListeners(window);

    const remove = vi.spyOn(window, "removeEventListener");

    const NavigationProvider = provider.default;

    const view = render(
      <StrictMode>
        <NavigationProvider>
          <Consumer id="strict-sidebar" />
        </NavigationProvider>
      </StrictMode>,
    );

    expect(view.getByTestId("strict-sidebar").textContent).toBe("expanded");

    act(() => {
      storage.saveSidebarPreference("collapsed");
    });

    expect(view.getByTestId("strict-sidebar").textContent).toBe("collapsed");

    view.unmount();

    const registrations = add.mock.calls.filter(([type]) => type === "storage");

    const removals = remove.mock.calls.filter(([type]) => type === "storage");

    expect(registrations.length).toBeGreaterThan(0);

    expect(removals).toHaveLength(registrations.length);

    for (const registration of registrations) {
      expect(removals.some((removal) => removal[1] === registration[1])).toBe(true);
    }
  });

  it("SSP028 synchronizes multiple navigation providers", () => {
    const NavigationProvider = provider.default;

    const view = render(
      <>
        <NavigationProvider>
          <Consumer id="first-sidebar" />
        </NavigationProvider>

        <NavigationProvider>
          <Consumer id="second-sidebar" />
        </NavigationProvider>
      </>,
    );

    act(() => {
      storage.saveSidebarPreference("collapsed");
    });

    expect(view.getByTestId("first-sidebar").textContent).toBe("collapsed");

    expect(view.getByTestId("second-sidebar").textContent).toBe("collapsed");
  });

  it("SSP029 preserves the deterministic server snapshot", () => {
    storage.saveSidebarPreference("collapsed");

    expect(storage.getSidebarPreference()).toBe("collapsed");

    expect(storage.getServerSidebarPreference()).toBe("expanded");

    const NavigationProvider = provider.default;

    const html = renderToString(
      <NavigationProvider>
        <Consumer id="server-sidebar" />
      </NavigationProvider>,
    );

    expect(html).toContain(">expanded</output>");
  });

  it("SSP030 synchronizes persisted preference after hydration", async () => {
    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    const NavigationProvider = provider.default;

    const element = (
      <NavigationProvider>
        <Consumer id="hydrated-sidebar" />
      </NavigationProvider>
    );

    const container = document.createElement("div");

    container.innerHTML = renderToString(element);

    expect(container.textContent).toBe("expanded");

    document.body.appendChild(container);

    browserCleanups.push(() => {
      container.remove();
    });

    const onRecoverableError = vi.fn();

    await act(async () => {
      const root = hydrateRoot(container, element, {
        onRecoverableError,
      });

      hydratedRoots.push(root);
    });

    expect(container.textContent).toBe("collapsed");

    expect(onRecoverableError).not.toHaveBeenCalled();
  });
});
