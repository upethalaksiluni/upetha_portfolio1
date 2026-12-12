// @vitest-environment jsdom

import { StrictMode, useContext } from "react";

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ThemeProvider, { ThemeContext } from "@/components/providers/ThemeProvider";

import { THEME_CONFIG, THEME_INITIALIZATION_SCRIPT } from "@/config/theme.config";

import type { ThemePreference } from "@/types/theme";

const ROOT = document.documentElement;

type Listener = () => void;

function createMediaQuery(initialMatches = false) {
  let matches = initialMatches;

  const modernListeners = new Set<Listener>();

  const legacyListeners = new Set<Listener>();

  const addEventListener = vi.fn((_type: string, listener: Listener) => {
    modernListeners.add(listener);
  });

  const removeEventListener = vi.fn((_type: string, listener: Listener) => {
    modernListeners.delete(listener);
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

    media: THEME_CONFIG.mediaQuery,

    onchange: null,

    addEventListener,

    removeEventListener,

    addListener,

    removeListener,

    dispatchEvent: vi.fn(() => true),
  } as unknown as MediaQueryList;

  const matchMedia = vi.fn(() => query);

  function emit(): void {
    for (const listener of Array.from(modernListeners)) {
      listener();
    }

    for (const listener of Array.from(legacyListeners)) {
      listener();
    }
  }

  function setMatches(value: boolean): void {
    matches = value;

    emit();
  }

  return {
    query,

    matchMedia,

    modernListeners,

    legacyListeners,

    addEventListener,

    removeEventListener,

    addListener,

    removeListener,

    emit,

    setMatches,
  };
}

function installMediaQuery(media: ReturnType<typeof createMediaQuery>): void {
  vi.stubGlobal("matchMedia", media.matchMedia);
}

function unavailable(): never {
  throw new Error("Browser capability unavailable");
}

function runInitialization(): void {
  const initialize = new Function("window", "document", THEME_INITIALIZATION_SCRIPT);

  initialize(window, document);
}

function setRootTheme(preference: ThemePreference, resolved: "dark" | "light"): void {
  ROOT.setAttribute(THEME_CONFIG.preferenceAttribute, preference);

  ROOT.setAttribute(THEME_CONFIG.themeAttribute, resolved);
}

function expectRootTheme(preference: ThemePreference, resolved: "dark" | "light"): void {
  expect(ROOT.getAttribute(THEME_CONFIG.preferenceAttribute)).toBe(preference);

  expect(ROOT.getAttribute(THEME_CONFIG.themeAttribute)).toBe(resolved);
}

function dispatchStorageChange(
  key: string | null,
  newValue: string | null,
  storageArea: Storage | null = window.localStorage,
): void {
  window.dispatchEvent(
    new StorageEvent("storage", {
      key,
      newValue,
      storageArea,
      url: window.location.href,
    }),
  );
}

function Consumer() {
  const theme = useContext(ThemeContext);

  if (!theme) {
    throw new Error("Theme context unavailable");
  }

  return (
    <div>
      <output data-testid="preference">{theme.preference}</output>

      <output data-testid="resolved-theme">{theme.resolvedTheme}</output>

      <button type="button" onClick={() => theme.setTheme("dark")}>
        Use dark
      </button>

      <button type="button" onClick={() => theme.setTheme("light")}>
        Use light
      </button>

      <button type="button" onClick={() => theme.setTheme("system")}>
        Use system
      </button>

      <p>Portfolio content remains available</p>
    </div>
  );
}

function renderProvider() {
  return render(
    <ThemeProvider>
      <Consumer />
    </ThemeProvider>,
  );
}

function expectConsumer(preference: ThemePreference, resolved: "dark" | "light"): void {
  expect(screen.getByTestId("preference").textContent).toBe(preference);

  expect(screen.getByTestId("resolved-theme").textContent).toBe(resolved);

  expectRootTheme(preference, resolved);
}

beforeEach(() => {
  window.localStorage.clear();

  window.sessionStorage.clear();

  setRootTheme("dark", "dark");

  installMediaQuery(createMediaQuery());
});

afterEach(() => {
  try {
    cleanup();
  } finally {
    vi.restoreAllMocks();

    vi.unstubAllGlobals();

    window.localStorage.clear();

    window.sessionStorage.clear();

    ROOT.removeAttribute(THEME_CONFIG.preferenceAttribute);

    ROOT.removeAttribute(THEME_CONFIG.themeAttribute);
  }
});

describe("Theme initialization resilience", () => {
  it("THR-001: initializes the default dark theme", () => {
    runInitialization();

    expectRootTheme("dark", "dark");
  });

  it("THR-002: restores a stored light preference", () => {
    window.localStorage.setItem(THEME_CONFIG.storageKey, "light");

    runInitialization();

    expectRootTheme("light", "light");
  });

  it.each([
    [true, "dark"],
    [false, "light"],
  ] as const)("THR-003: resolves system preference with matches=%s", (matches, resolved) => {
    installMediaQuery(createMediaQuery(matches));

    window.localStorage.setItem(THEME_CONFIG.storageKey, "system");

    runInitialization();

    expectRootTheme("system", resolved);
  });

  it("THR-004: tolerates missing matchMedia", () => {
    window.localStorage.setItem(THEME_CONFIG.storageKey, "system");

    vi.stubGlobal("matchMedia", undefined);

    expect(runInitialization).not.toThrow();

    expectRootTheme("system", "dark");
  });

  it("THR-005: tolerates throwing matchMedia", () => {
    window.localStorage.setItem(THEME_CONFIG.storageKey, "system");

    vi.stubGlobal("matchMedia", vi.fn(unavailable));

    expect(runInitialization).not.toThrow();

    expectRootTheme("system", "dark");
  });

  it.each([null, undefined, {}, { matches: "invalid" }])(
    "THR-006: handles malformed media-query result %j",
    (result) => {
      window.localStorage.setItem(THEME_CONFIG.storageKey, "system");

      vi.stubGlobal(
        "matchMedia",
        vi.fn(() => result),
      );

      expect(runInitialization).not.toThrow();

      expectRootTheme("system", "dark");
    },
  );

  it("THR-007: tolerates a throwing matches getter", () => {
    window.localStorage.setItem(THEME_CONFIG.storageKey, "system");

    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        get matches() {
          return unavailable();
        },
      })),
    );

    expect(runInitialization).not.toThrow();

    expectRootTheme("system", "dark");
  });

  it("THR-008: preserves explicit light without matchMedia", () => {
    window.localStorage.setItem(THEME_CONFIG.storageKey, "light");

    vi.stubGlobal("matchMedia", undefined);

    runInitialization();

    expectRootTheme("light", "light");
  });

  it("THR-009: handles denied storage access", () => {
    const spy = vi.spyOn(window, "localStorage", "get").mockImplementation(unavailable);

    try {
      expect(runInitialization).not.toThrow();

      expectRootTheme("dark", "dark");
    } finally {
      spy.mockRestore();
    }
  });

  it("THR-010: rejects invalid stored preferences", () => {
    window.localStorage.setItem(THEME_CONFIG.storageKey, "invalid");

    runInitialization();

    expectRootTheme("dark", "dark");
  });

  it("THR-011: does not write during initialization", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem");

    runInitialization();

    expect(spy).not.toHaveBeenCalled();
  });
});

describe("Theme provider capability resilience", () => {
  it("THR-012: renders without matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);

    renderProvider();

    expectConsumer("dark", "dark");

    expect(screen.getByText("Portfolio content remains available")).toBeTruthy();
  });

  it("THR-013: renders when matchMedia throws", () => {
    vi.stubGlobal("matchMedia", vi.fn(unavailable));

    renderProvider();

    expectConsumer("dark", "dark");
  });

  it("THR-014: selects system with missing matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);

    renderProvider();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Use system",
      }),
    );

    expectConsumer("system", "dark");

    expect(window.localStorage.getItem(THEME_CONFIG.storageKey)).toBe("system");
  });

  it("THR-015: preserves explicit light with missing matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);

    renderProvider();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Use light",
      }),
    );

    expectConsumer("light", "light");
  });

  it("THR-016: updates with system color-scheme changes", () => {
    const media = createMediaQuery(false);

    installMediaQuery(media);

    setRootTheme("system", "light");

    renderProvider();

    act(() => {
      media.setMatches(true);
    });

    expectConsumer("system", "dark");
  });

  it("THR-017: ignores system changes with explicit preference", () => {
    const media = createMediaQuery(false);

    installMediaQuery(media);

    setRootTheme("light", "light");

    renderProvider();

    act(() => {
      media.setMatches(true);
    });

    expectConsumer("light", "light");
  });

  it("THR-018: supports legacy media-query listeners", () => {
    const media = createMediaQuery(false);

    Object.defineProperty(media.query, "addEventListener", {
      value: undefined,
    });

    installMediaQuery(media);

    setRootTheme("system", "light");

    renderProvider();

    act(() => {
      media.setMatches(true);
    });

    expectConsumer("system", "dark");
  });

  it("THR-019: recovers from modern registration failure", () => {
    const media = createMediaQuery(false);

    media.addEventListener.mockImplementation(unavailable);

    installMediaQuery(media);

    setRootTheme("system", "light");

    renderProvider();

    act(() => {
      media.setMatches(true);
    });

    expectConsumer("system", "dark");
  });

  it("THR-020: renders when both registration APIs fail", () => {
    const media = createMediaQuery();

    media.addEventListener.mockImplementation(unavailable);

    media.addListener.mockImplementation(unavailable);

    installMediaQuery(media);

    renderProvider();

    expectConsumer("dark", "dark");
  });

  it("THR-021: tolerates media-query cleanup failure", () => {
    const media = createMediaQuery();

    media.removeEventListener.mockImplementation(unavailable);

    installMediaQuery(media);

    const view = renderProvider();

    expect(() => view.unmount()).not.toThrow();
  });

  it("THR-022: ignores stale callbacks after unmount", () => {
    const media = createMediaQuery(false);

    media.removeEventListener.mockImplementation(unavailable);

    installMediaQuery(media);

    setRootTheme("system", "light");

    const view = renderProvider();

    view.unmount();

    media.setMatches(true);

    expectRootTheme("system", "light");
  });

  it("THR-023: supports StrictMode subscription cleanup", () => {
    const media = createMediaQuery();

    installMediaQuery(media);

    const view = render(
      <StrictMode>
        <ThemeProvider>
          <Consumer />
        </ThemeProvider>
      </StrictMode>,
    );

    expectConsumer("dark", "dark");

    view.unmount();

    expect(media.modernListeners.size).toBe(0);

    expect(media.legacyListeners.size).toBe(0);
  });
});

describe("Theme provider storage resilience", () => {
  it("THR-024: persists explicit preference changes", () => {
    renderProvider();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Use light",
      }),
    );

    expectConsumer("light", "light");

    expect(window.localStorage.getItem(THEME_CONFIG.storageKey)).toBe("light");
  });

  it("THR-025: preserves theme when storage writes fail", () => {
    renderProvider();

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(unavailable);

    try {
      fireEvent.click(
        screen.getByRole("button", {
          name: "Use light",
        }),
      );

      expectConsumer("light", "light");
    } finally {
      spy.mockRestore();
    }
  });

  it("THR-026: accepts localStorage theme changes", () => {
    renderProvider();

    act(() => {
      dispatchStorageChange(THEME_CONFIG.storageKey, "light");
    });

    expectConsumer("light", "light");
  });

  it("THR-027: ignores sessionStorage theme changes", () => {
    renderProvider();

    act(() => {
      dispatchStorageChange(THEME_CONFIG.storageKey, "light", window.sessionStorage);
    });

    expectConsumer("dark", "dark");
  });

  it("THR-028: ignores events without a storage area", () => {
    renderProvider();

    act(() => {
      dispatchStorageChange(THEME_CONFIG.storageKey, "light", null);
    });

    expectConsumer("dark", "dark");
  });

  it("THR-029: ignores unrelated storage keys", () => {
    renderProvider();

    act(() => {
      dispatchStorageChange("unrelated-key", "light");
    });

    expectConsumer("dark", "dark");
  });

  it("THR-030: restores default after preference removal", () => {
    setRootTheme("light", "light");

    renderProvider();

    act(() => {
      dispatchStorageChange(THEME_CONFIG.storageKey, null);
    });

    expectConsumer("dark", "dark");
  });

  it("THR-031: restores default after storage clear", () => {
    setRootTheme("light", "light");

    renderProvider();

    act(() => {
      dispatchStorageChange(null, null);
    });

    expectConsumer("dark", "dark");
  });

  it("THR-032: rejects invalid cross-document preferences", () => {
    setRootTheme("light", "light");

    renderProvider();

    act(() => {
      dispatchStorageChange(THEME_CONFIG.storageKey, "invalid");
    });

    expectConsumer("dark", "dark");
  });

  it("THR-033: does not persist cross-document changes", () => {
    renderProvider();

    const spy = vi.spyOn(Storage.prototype, "setItem");

    act(() => {
      dispatchStorageChange(THEME_CONFIG.storageKey, "light");
    });

    expectConsumer("light", "light");

    expect(spy).not.toHaveBeenCalled();
  });

  it("THR-034: does not persist system color-scheme changes", () => {
    const media = createMediaQuery(false);

    installMediaQuery(media);

    setRootTheme("system", "light");

    renderProvider();

    const spy = vi.spyOn(Storage.prototype, "setItem");

    act(() => {
      media.setMatches(true);
    });

    expectConsumer("system", "dark");

    expect(spy).not.toHaveBeenCalled();
  });

  it("THR-035: tolerates denied storage-area access", () => {
    renderProvider();

    const storageArea = window.localStorage;

    const spy = vi.spyOn(window, "localStorage", "get").mockImplementation(unavailable);

    try {
      act(() => {
        dispatchStorageChange(THEME_CONFIG.storageKey, "light", storageArea);
      });

      expectConsumer("dark", "dark");
    } finally {
      spy.mockRestore();
    }
  });
});
