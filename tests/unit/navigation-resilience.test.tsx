// @vitest-environment jsdom

import { StrictMode, useContext, type ReactNode } from "react";

import { act, cleanup, render, renderHook } from "@testing-library/react";

import { renderToString } from "react-dom/server";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NAVIGATION_CONFIG } from "@/config/navigation.config";

import type { NavigationContextValue } from "@/types/navigation";

type StorageModule = typeof import("@/lib/utils/sidebar-storage");

type ProviderModule = typeof import("@/components/providers/NavigationProvider");

type Listener = () => void;

let storage: StorageModule;

let provider: ProviderModule;

let subscriptions: Array<() => void>;

const STORAGE_KEY = NAVIGATION_CONFIG.storageKey;

const DESKTOP_BREAKPOINT = NAVIGATION_CONFIG.desktopBreakpoint;

function setViewportWidth(width: number): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
}

function resizeViewport(width: number): void {
  setViewportWidth(width);

  act(() => {
    window.dispatchEvent(new Event("resize"));
  });
}

function createMediaQuery(initialMatches = false) {
  let matches = initialMatches;

  const modernListeners = new Set<Listener>();

  const legacyListeners = new Set<Listener>();

  const addEventListener = vi.fn((event: string, listener: Listener) => {
    if (event === "change") {
      modernListeners.add(listener);
    }
  });

  const removeEventListener = vi.fn((event: string, listener: Listener) => {
    if (event === "change") {
      modernListeners.delete(listener);
    }
  });

  const addListener = vi.fn((listener: Listener) => {
    legacyListeners.add(listener);
  });

  const removeListener = vi.fn((listener: Listener) => {
    legacyListeners.delete(listener);
  });

  const query = {
    get matches() {
      return matches;
    },

    media: NAVIGATION_CONFIG.desktopMediaQuery,

    onchange: null,

    addEventListener,

    removeEventListener,

    addListener,

    removeListener,

    dispatchEvent: vi.fn(() => true),
  };

  function setMatches(value: boolean): void {
    matches = value;

    act(() => {
      for (const listener of [...modernListeners]) {
        listener();
      }

      for (const listener of [...legacyListeners]) {
        listener();
      }
    });
  }

  return {
    query,
    modernListeners,
    legacyListeners,
    addEventListener,
    removeEventListener,
    addListener,
    removeListener,
    setMatches,
  };
}

function installMediaQuery(query: ReturnType<typeof createMediaQuery>): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => query.query),
  );
}

function subscribe(listener: Listener): () => void {
  const unsubscribe = storage.subscribeToSidebarPreference(listener);

  subscriptions.push(unsubscribe);

  return unsubscribe;
}

function dispatchStorageEvent(
  key: string | null,
  newValue: string | null,
  storageArea: Storage | null = window.localStorage,
): void {
  act(() => {
    window.dispatchEvent(
      new StorageEvent("storage", {
        key,
        newValue,
        storageArea,
      }),
    );
  });
}

function renderNavigation(strict = false) {
  function Wrapper({ children }: { readonly children: ReactNode }) {
    const NavigationProvider = provider.default;

    const content = <NavigationProvider>{children}</NavigationProvider>;

    return strict ? <StrictMode>{content}</StrictMode> : content;
  }

  return renderHook(
    (): NavigationContextValue => {
      const context = useContext(provider.NavigationContext);

      if (!context) {
        throw new Error("Navigation context is unavailable.");
      }

      return context;
    },
    {
      wrapper: Wrapper,
    },
  );
}

beforeEach(async () => {
  vi.resetModules();

  window.localStorage.clear();

  window.sessionStorage.clear();

  setViewportWidth(768);

  subscriptions = [];

  installMediaQuery(createMediaQuery(false));

  storage = await import("@/lib/utils/sidebar-storage");

  provider = await import("@/components/providers/NavigationProvider");
});

afterEach(() => {
  cleanup();

  for (const unsubscribe of subscriptions) {
    unsubscribe();
  }

  vi.restoreAllMocks();

  vi.unstubAllGlobals();

  window.localStorage.clear();

  window.sessionStorage.clear();

  setViewportWidth(DESKTOP_BREAKPOINT);
});

describe("Navigation resilience: sidebar storage", () => {
  it("NR001 returns the configured server preference", () => {
    expect(storage.getServerSidebarPreference()).toBe(NAVIGATION_CONFIG.defaultSidebarPreference);
  });

  it("NR002 returns the default when storage is empty", () => {
    storage.refreshSidebarPreference();

    expect(storage.getSidebarPreference()).toBe("expanded");
  });

  it("NR003 reads a valid stored preference", () => {
    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    storage.refreshSidebarPreference();

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("NR004 rejects an invalid stored preference", () => {
    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    storage.refreshSidebarPreference();

    expect(storage.getSidebarPreference()).toBe("collapsed");

    window.localStorage.setItem(STORAGE_KEY, "invalid");

    storage.refreshSidebarPreference();

    expect(storage.getSidebarPreference()).toBe("expanded");
  });

  it("NR005 persists a valid preference", () => {
    storage.saveSidebarPreference("collapsed");

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("collapsed");

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("NR006 rejects an invalid runtime preference", () => {
    storage.saveSidebarPreference("invalid" as never);

    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("NR007 returns the default when storage reads fail", () => {
    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage read unavailable");
    });

    storage.refreshSidebarPreference();

    expect(read).toHaveBeenCalledWith(STORAGE_KEY);

    expect(storage.getSidebarPreference()).toBe("expanded");
  });

  it("NR008 preserves the last successfully read preference", () => {
    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    storage.refreshSidebarPreference();

    expect(storage.getSidebarPreference()).toBe("collapsed");

    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage read unavailable");
    });

    storage.refreshSidebarPreference();

    expect(read).toHaveBeenCalledWith(STORAGE_KEY);

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("NR009 preserves a preference after a write failure", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage write unavailable");
    });

    storage.saveSidebarPreference("collapsed");

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("NR010 recovers after a temporary read failure", () => {
    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Temporary read failure");
    });

    storage.refreshSidebarPreference();

    expect(read).toHaveBeenCalledWith(STORAGE_KEY);

    expect(storage.getSidebarPreference()).toBe("expanded");

    read.mockRestore();

    storage.refreshSidebarPreference();

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("NR011 persists a pending preference after recovery", () => {
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Temporary write failure");
    });

    storage.saveSidebarPreference("collapsed");

    expect(write).toHaveBeenCalledWith(STORAGE_KEY, "collapsed");

    expect(storage.getSidebarPreference()).toBe("collapsed");

    write.mockRestore();

    expect(storage.getSidebarPreference()).toBe("collapsed");

    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

    storage.refreshSidebarPreference();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("collapsed");

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("NR012 preserves the latest pending preference", () => {
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Temporary write failure");
    });

    storage.saveSidebarPreference("collapsed");

    storage.saveSidebarPreference("expanded");

    expect(write).toHaveBeenCalledTimes(2);

    write.mockRestore();

    expect(storage.getSidebarPreference()).toBe("expanded");

    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

    storage.refreshSidebarPreference();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("expanded");

    expect(storage.getSidebarPreference()).toBe("expanded");
  });

  it("NR013 handles an unavailable localStorage getter", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("Storage access denied");
    });

    storage.saveSidebarPreference("collapsed");

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("NR014 notifies subscribers after saving", () => {
    const listener = vi.fn();

    subscribe(listener);

    storage.saveSidebarPreference("collapsed");

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("NR015 supports independent subscribers", () => {
    const first = vi.fn();

    const second = vi.fn();

    const unsubscribeFirst = subscribe(first);

    subscribe(second);

    unsubscribeFirst();

    storage.saveSidebarPreference("collapsed");

    expect(first).not.toHaveBeenCalled();

    expect(second).toHaveBeenCalledTimes(1);
  });

  it("NR016 supports duplicate callback registrations", () => {
    const listener = vi.fn();

    const unsubscribeFirst = subscribe(listener);

    subscribe(listener);

    storage.saveSidebarPreference("collapsed");

    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribeFirst();

    storage.saveSidebarPreference("expanded");

    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("NR017 supports idempotent unsubscription", () => {
    const listener = vi.fn();

    const unsubscribe = subscribe(listener);

    unsubscribe();

    unsubscribe();

    storage.saveSidebarPreference("collapsed");

    expect(listener).not.toHaveBeenCalled();
  });

  it("NR018 synchronizes a local storage event", () => {
    const listener = vi.fn();

    subscribe(listener);

    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    dispatchStorageEvent(STORAGE_KEY, "collapsed");

    expect(listener).toHaveBeenCalledTimes(1);

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("NR019 ignores unrelated storage keys", () => {
    const listener = vi.fn();

    subscribe(listener);

    dispatchStorageEvent("unrelated-key", "collapsed");

    expect(listener).not.toHaveBeenCalled();
  });

  it("NR020 ignores session storage events", () => {
    const listener = vi.fn();

    subscribe(listener);

    dispatchStorageEvent(STORAGE_KEY, "collapsed", window.sessionStorage);

    expect(listener).not.toHaveBeenCalled();

    expect(storage.getSidebarPreference()).toBe("expanded");
  });

  it("NR021 ignores events without a storage source", () => {
    const listener = vi.fn();

    subscribe(listener);

    dispatchStorageEvent(STORAGE_KEY, "collapsed", null);

    expect(listener).not.toHaveBeenCalled();
  });

  it("NR022 restores the default after preference removal", () => {
    storage.saveSidebarPreference("collapsed");

    const listener = vi.fn();

    subscribe(listener);

    window.localStorage.removeItem(STORAGE_KEY);

    dispatchStorageEvent(STORAGE_KEY, null);

    expect(listener).toHaveBeenCalledTimes(1);

    expect(storage.getSidebarPreference()).toBe("expanded");
  });

  it("NR023 handles local storage clearing", () => {
    storage.saveSidebarPreference("collapsed");

    const listener = vi.fn();

    subscribe(listener);

    window.localStorage.clear();

    dispatchStorageEvent(null, null);

    expect(listener).toHaveBeenCalledTimes(1);

    expect(storage.getSidebarPreference()).toBe("expanded");
  });

  it("NR024 preserves a pending local preference during external changes", () => {
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Temporary write failure");
    });

    storage.saveSidebarPreference("collapsed");

    subscribe(vi.fn());

    dispatchStorageEvent(STORAGE_KEY, "expanded");

    expect(storage.getSidebarPreference()).toBe("collapsed");

    write.mockRestore();

    expect(storage.getSidebarPreference()).toBe("collapsed");
  });

  it("NR025 attaches one shared storage listener", () => {
    const add = vi.spyOn(window, "addEventListener");

    subscribe(vi.fn());

    subscribe(vi.fn());

    const calls = add.mock.calls.filter(([event]) => event === "storage");

    expect(calls).toHaveLength(1);
  });

  it("NR026 removes the shared listener after the final subscription", () => {
    const remove = vi.spyOn(window, "removeEventListener");

    const first = subscribe(vi.fn());

    const second = subscribe(vi.fn());

    first();

    expect(remove.mock.calls.filter(([event]) => event === "storage")).toHaveLength(0);

    second();

    expect(remove.mock.calls.filter(([event]) => event === "storage")).toHaveLength(1);
  });

  it("NR027 suppresses callbacks after listener removal fails", () => {
    const listener = vi.fn();

    const add = vi.spyOn(window, "addEventListener");

    const unsubscribe = subscribe(listener);

    const registration = add.mock.calls.find(([event]) => event === "storage");

    expect(registration).toBeDefined();

    const callback = registration?.[1] as EventListener;

    const remove = vi.spyOn(window, "removeEventListener").mockImplementation(() => {
      throw new Error("Removal unavailable");
    });

    unsubscribe();

    callback(
      new StorageEvent("storage", {
        key: STORAGE_KEY,
        newValue: "collapsed",
        storageArea: window.localStorage,
      }),
    );

    expect(listener).not.toHaveBeenCalled();

    remove.mockRestore();

    window.removeEventListener("storage", callback);
  });

  it("NR028 retains local notifications after storage listener registration fails", () => {
    const add = vi.spyOn(window, "addEventListener").mockImplementation(() => {
      throw new Error("Registration unavailable");
    });

    const listener = vi.fn();

    subscribe(listener);

    add.mockRestore();

    storage.saveSidebarPreference("collapsed");

    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("Navigation resilience: provider contract", () => {
  it("NR029 exposes the existing navigation context", () => {
    const { result } = renderNavigation();

    expect(result.current.sidebarPreference).toBe("expanded");

    expect(result.current.isSidebarCollapsed).toBe(false);

    expect(result.current.isMobileNavigationOpen).toBe(false);

    expect(result.current.setSidebarPreference).toBeTypeOf("function");

    expect(result.current.toggleSidebar).toBeTypeOf("function");

    expect(result.current.openMobileNavigation).toBeTypeOf("function");

    expect(result.current.closeMobileNavigation).toBeTypeOf("function");

    expect(result.current.toggleMobileNavigation).toBeTypeOf("function");
  });

  it("NR030 updates sidebar preference through the provider", () => {
    const { result } = renderNavigation();

    act(() => {
      result.current.setSidebarPreference("collapsed");
    });

    expect(result.current.isSidebarCollapsed).toBe(true);
  });

  it("NR031 toggles the sidebar in both directions", () => {
    const { result } = renderNavigation();

    act(() => {
      result.current.toggleSidebar();
    });

    expect(result.current.sidebarPreference).toBe("collapsed");

    act(() => {
      result.current.toggleSidebar();
    });

    expect(result.current.sidebarPreference).toBe("expanded");
  });

  it("NR032 opens the mobile navigation", () => {
    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    expect(result.current.isMobileNavigationOpen).toBe(true);
  });

  it("NR033 closes the mobile navigation", () => {
    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    act(() => {
      result.current.closeMobileNavigation();
    });

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR034 toggles the mobile navigation", () => {
    const { result } = renderNavigation();

    act(() => {
      result.current.toggleMobileNavigation();
    });

    expect(result.current.isMobileNavigationOpen).toBe(true);

    act(() => {
      result.current.toggleMobileNavigation();
    });

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR035 prevents mobile navigation opening on desktop", () => {
    installMediaQuery(createMediaQuery(true));

    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR036 prevents mobile navigation toggling on desktop", () => {
    installMediaQuery(createMediaQuery(true));

    const { result } = renderNavigation();

    act(() => {
      result.current.toggleMobileNavigation();
    });

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR037 closes the drawer after a desktop media-query change", () => {
    const media = createMediaQuery(false);

    installMediaQuery(media);

    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    media.setMatches(true);

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR038 does not reopen the drawer when returning to mobile", () => {
    const media = createMediaQuery(false);

    installMediaQuery(media);

    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    media.setMatches(true);

    media.setMatches(false);

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR039 supports mobile navigation without matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);

    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    expect(result.current.isMobileNavigationOpen).toBe(true);
  });

  it("NR040 prevents desktop opening without matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);

    setViewportWidth(DESKTOP_BREAKPOINT);

    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR041 handles a throwing matchMedia implementation", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => {
        throw new Error("matchMedia unavailable");
      }),
    );

    const { result } = renderNavigation();

    act(() => {
      result.current.toggleMobileNavigation();
    });

    expect(result.current.isMobileNavigationOpen).toBe(true);
  });

  it.each([null, undefined, {}, { matches: "invalid" }])(
    "NR042 handles malformed media-query result %j",
    (value) => {
      vi.stubGlobal(
        "matchMedia",
        vi.fn(() => value),
      );

      const { result } = renderNavigation();

      act(() => {
        result.current.openMobileNavigation();
      });

      expect(result.current.isMobileNavigationOpen).toBe(true);
    },
  );

  it("NR043 handles a throwing matches getter", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        get matches() {
          throw new Error("Unreadable matches");
        },
      })),
    );

    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    expect(result.current.isMobileNavigationOpen).toBe(true);
  });

  it("NR044 closes the drawer through resize fallback", () => {
    vi.stubGlobal("matchMedia", undefined);

    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    resizeViewport(DESKTOP_BREAKPOINT);

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR045 preserves the drawer below the desktop breakpoint", () => {
    vi.stubGlobal("matchMedia", undefined);

    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    resizeViewport(DESKTOP_BREAKPOINT - 1);

    expect(result.current.isMobileNavigationOpen).toBe(true);
  });

  it("NR046 supports legacy media-query listeners", () => {
    const media = createMediaQuery(false);

    Object.defineProperty(media.query, "addEventListener", {
      value: undefined,
    });

    Object.defineProperty(media.query, "removeEventListener", {
      value: undefined,
    });

    installMediaQuery(media);

    const { result } = renderNavigation();

    expect(media.addListener).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.openMobileNavigation();
    });

    media.setMatches(true);

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR047 falls back after modern listener registration fails", () => {
    const media = createMediaQuery(false);

    media.addEventListener.mockImplementation(() => {
      throw new Error("Modern listener failure");
    });

    installMediaQuery(media);

    const { result } = renderNavigation();

    expect(media.addListener).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.openMobileNavigation();
    });

    media.setMatches(true);

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR048 supports resize when both media listener APIs fail", () => {
    const media = createMediaQuery(false);

    media.addEventListener.mockImplementation(() => {
      throw new Error("Modern listener failure");
    });

    media.addListener.mockImplementation(() => {
      throw new Error("Legacy listener failure");
    });

    installMediaQuery(media);

    const { result } = renderNavigation();

    act(() => {
      result.current.openMobileNavigation();
    });

    media.setMatches(true);

    resizeViewport(DESKTOP_BREAKPOINT);

    expect(result.current.isMobileNavigationOpen).toBe(false);
  });

  it("NR049 handles media-query removal failure during unmount", () => {
    const media = createMediaQuery(false);

    media.removeEventListener.mockImplementation(() => {
      throw new Error("Removal failure");
    });

    installMediaQuery(media);

    const { unmount } = renderNavigation();

    expect(() => {
      unmount();
    }).not.toThrow();

    expect(() => {
      media.setMatches(true);
    }).not.toThrow();
  });

  it("NR050 removes modern media-query listeners on unmount", () => {
    const media = createMediaQuery(false);

    installMediaQuery(media);

    const { unmount } = renderNavigation();

    expect(media.modernListeners.size).toBe(1);

    unmount();

    expect(media.modernListeners.size).toBe(0);
  });

  it("NR051 removes the resize listener on unmount", () => {
    const add = vi.spyOn(window, "addEventListener");

    const remove = vi.spyOn(window, "removeEventListener");

    const { unmount } = renderNavigation();

    const registration = add.mock.calls.find(([event]) => event === "resize");

    expect(registration).toBeDefined();

    unmount();

    expect(remove).toHaveBeenCalledWith("resize", registration?.[1]);
  });

  it("NR052 maintains balanced StrictMode media-query subscriptions", () => {
    const media = createMediaQuery(false);

    installMediaQuery(media);

    const { unmount } = renderNavigation(true);

    expect(media.modernListeners.size).toBe(1);

    unmount();

    expect(media.modernListeners.size).toBe(0);

    expect(media.addEventListener.mock.calls.length).toBe(
      media.removeEventListener.mock.calls.length,
    );
  });

  it("NR053 synchronizes sidebar changes between provider consumers", () => {
    const first = renderNavigation();

    const second = renderNavigation();

    act(() => {
      first.result.current.setSidebarPreference("collapsed");
    });

    expect(first.result.current.isSidebarCollapsed).toBe(true);

    expect(second.result.current.isSidebarCollapsed).toBe(true);
  });

  it("NR054 renders using the deterministic server snapshot", () => {
    const NavigationProvider = provider.default;

    window.localStorage.setItem(STORAGE_KEY, "collapsed");

    function Consumer() {
      const context = useContext(provider.NavigationContext);

      return <span>{context?.sidebarPreference}</span>;
    }

    const html = renderToString(
      <NavigationProvider>
        <Consumer />
      </NavigationProvider>,
    );

    expect(html).toContain("expanded");
  });

  it("NR055 renders provider children successfully", () => {
    const NavigationProvider = provider.default;

    const view = render(
      <NavigationProvider>
        <div>Portfolio navigation content</div>
      </NavigationProvider>,
    );

    expect(view.getByText("Portfolio navigation content")).toBeDefined();
  });
});
