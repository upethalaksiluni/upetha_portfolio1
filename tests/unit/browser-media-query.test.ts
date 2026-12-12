// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getBrowserMediaQuery,
  matchesBrowserMediaQuery,
  readMediaQueryMatches,
  subscribeToMediaQuery,
} from "@/lib/utils/browser-media-query";

const QUERY = "(prefers-reduced-motion: reduce)";

type Listener = () => void;

function createMediaQuery(matches = false) {
  const modernListeners = new Set<Listener>();

  const legacyListeners = new Set<Listener>();

  const addEventListener = vi.fn((_event: string, listener: Listener) => {
    modernListeners.add(listener);
  });

  const removeEventListener = vi.fn((_event: string, listener: Listener) => {
    modernListeners.delete(listener);
  });

  const addListener = vi.fn((listener: Listener) => {
    legacyListeners.add(listener);
  });

  const removeListener = vi.fn((listener: Listener) => {
    legacyListeners.delete(listener);
  });

  const query = {
    matches,
    media: QUERY,
    onchange: null,
    addEventListener,
    removeEventListener,
    addListener,
    removeListener,
    dispatchEvent: vi.fn(() => true),
  } as unknown as MediaQueryList;

  function emit(): void {
    for (const listener of Array.from(modernListeners)) {
      listener();
    }

    for (const listener of Array.from(legacyListeners)) {
      listener();
    }
  }

  return {
    query,
    modernListeners,
    legacyListeners,
    addEventListener,
    removeEventListener,
    addListener,
    removeListener,
    emit,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Browser media-query capability", () => {
  it("BMQ-001: returns a valid media query", () => {
    const media = createMediaQuery();

    const matchMedia = vi.fn(() => media.query);

    vi.stubGlobal("matchMedia", matchMedia);

    expect(getBrowserMediaQuery(QUERY)).toBe(media.query);

    expect(matchMedia).toHaveBeenCalledWith(QUERY);
  });

  it("BMQ-002: handles missing matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);

    expect(getBrowserMediaQuery(QUERY)).toBeNull();
  });

  it("BMQ-003: handles throwing matchMedia", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => {
        throw new Error("Unavailable");
      }),
    );

    expect(getBrowserMediaQuery(QUERY)).toBeNull();
  });

  it("BMQ-004: handles a null response", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => null),
    );

    expect(getBrowserMediaQuery(QUERY)).toBeNull();
  });

  it("BMQ-005: rejects malformed matches", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: "true" })),
    );

    expect(getBrowserMediaQuery(QUERY)).toBeNull();
  });

  it("BMQ-006: handles a throwing matches getter", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        get matches() {
          throw new Error("Unavailable");
        },
      })),
    );

    expect(getBrowserMediaQuery(QUERY)).toBeNull();
  });

  it("BMQ-007: reads a true media-query result", () => {
    const media = createMediaQuery(true);

    expect(readMediaQueryMatches(media.query, false)).toBe(true);
  });

  it("BMQ-008: reads a false media-query result", () => {
    const media = createMediaQuery(false);

    expect(readMediaQueryMatches(media.query, true)).toBe(false);
  });

  it("BMQ-009: supports a true fallback", () => {
    expect(readMediaQueryMatches(null, true)).toBe(true);
  });

  it("BMQ-010: supports a false fallback", () => {
    expect(readMediaQueryMatches(null, false)).toBe(false);
  });

  it("BMQ-011: handles matches getter failure during reading", () => {
    const media = createMediaQuery();

    Object.defineProperty(media.query, "matches", {
      get() {
        throw new Error("Unavailable");
      },
    });

    expect(readMediaQueryMatches(media.query, true)).toBe(true);
  });

  it("BMQ-012: resolves a browser media query", () => {
    const media = createMediaQuery(true);

    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => media.query),
    );

    expect(matchesBrowserMediaQuery(QUERY, false)).toBe(true);
  });

  it("BMQ-013: resolves unavailable queries using fallback", () => {
    vi.stubGlobal("matchMedia", undefined);

    expect(matchesBrowserMediaQuery(QUERY, true)).toBe(true);

    expect(matchesBrowserMediaQuery(QUERY, false)).toBe(false);
  });
});

describe("Browser media-query subscriptions", () => {
  it("BMQ-014: registers a modern listener", () => {
    const media = createMediaQuery();

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    media.emit();

    expect(listener).toHaveBeenCalledTimes(1);

    expect(media.addEventListener).toHaveBeenCalledTimes(1);

    expect(media.addListener).not.toHaveBeenCalled();

    cleanup();
  });

  it("BMQ-015: removes a modern listener", () => {
    const media = createMediaQuery();

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    cleanup();

    media.emit();

    expect(listener).not.toHaveBeenCalled();

    expect(media.modernListeners.size).toBe(0);
  });

  it("BMQ-016: modern cleanup is idempotent", () => {
    const media = createMediaQuery();

    const cleanup = subscribeToMediaQuery(media.query, vi.fn());

    cleanup();
    cleanup();

    expect(media.removeEventListener).toHaveBeenCalledTimes(1);
  });

  it("BMQ-017: supports legacy listeners", () => {
    const media = createMediaQuery();

    Object.defineProperty(media.query, "addEventListener", {
      value: undefined,
    });

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    media.emit();

    expect(listener).toHaveBeenCalledTimes(1);

    expect(media.addListener).toHaveBeenCalledTimes(1);

    cleanup();
  });

  it("BMQ-018: removes legacy listeners", () => {
    const media = createMediaQuery();

    Object.defineProperty(media.query, "addEventListener", {
      value: undefined,
    });

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    cleanup();

    media.emit();

    expect(listener).not.toHaveBeenCalled();

    expect(media.legacyListeners.size).toBe(0);
  });

  it("BMQ-019: legacy cleanup is idempotent", () => {
    const media = createMediaQuery();

    Object.defineProperty(media.query, "addEventListener", {
      value: undefined,
    });

    const cleanup = subscribeToMediaQuery(media.query, vi.fn());

    cleanup();
    cleanup();

    expect(media.removeListener).toHaveBeenCalledTimes(1);
  });

  it("BMQ-020: falls back after modern registration failure", () => {
    const media = createMediaQuery();

    media.addEventListener.mockImplementation(() => {
      throw new Error("Registration failed");
    });

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    media.emit();

    expect(listener).toHaveBeenCalledTimes(1);

    expect(media.addListener).toHaveBeenCalledTimes(1);

    cleanup();
  });

  it("BMQ-021: isolates partially registered modern callbacks", () => {
    const media = createMediaQuery();

    media.addEventListener.mockImplementation((_event, listener) => {
      media.modernListeners.add(listener);

      throw new Error("Partial registration");
    });

    media.removeEventListener.mockImplementation(() => {
      throw new Error("Removal failed");
    });

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    expect(media.modernListeners.size).toBe(1);

    expect(media.legacyListeners.size).toBe(1);

    media.emit();

    expect(listener).toHaveBeenCalledTimes(1);

    cleanup();

    media.emit();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("BMQ-022: ignores stale callbacks after modern cleanup failure", () => {
    const media = createMediaQuery();

    media.removeEventListener.mockImplementation(() => {
      throw new Error("Removal failed");
    });

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    cleanup();

    media.emit();

    expect(listener).not.toHaveBeenCalled();
  });

  it("BMQ-023: ignores stale callbacks after legacy cleanup failure", () => {
    const media = createMediaQuery();

    Object.defineProperty(media.query, "addEventListener", {
      value: undefined,
    });

    media.removeListener.mockImplementation(() => {
      throw new Error("Removal failed");
    });

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    cleanup();

    media.emit();

    expect(listener).not.toHaveBeenCalled();
  });

  it("BMQ-024: tolerates failure of both registration APIs", () => {
    const media = createMediaQuery();

    media.addEventListener.mockImplementation(() => {
      throw new Error("Modern registration failed");
    });

    media.addListener.mockImplementation(() => {
      throw new Error("Legacy registration failed");
    });

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    expect(cleanup).not.toThrow();

    media.emit();

    expect(listener).not.toHaveBeenCalled();
  });

  it("BMQ-025: handles partial legacy registration failure", () => {
    const media = createMediaQuery();

    Object.defineProperty(media.query, "addEventListener", {
      value: undefined,
    });

    media.addListener.mockImplementation((listener) => {
      media.legacyListeners.add(listener);

      throw new Error("Partial legacy registration");
    });

    media.removeListener.mockImplementation(() => {
      throw new Error("Removal failed");
    });

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    media.emit();

    expect(listener).not.toHaveBeenCalled();

    expect(cleanup).not.toThrow();
  });

  it("BMQ-026: tolerates unavailable subscription methods", () => {
    const media = createMediaQuery();

    for (const method of [
      "addEventListener",
      "removeEventListener",
      "addListener",
      "removeListener",
    ]) {
      Object.defineProperty(media.query, method, {
        value: undefined,
      });
    }

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    expect(cleanup).not.toThrow();

    expect(listener).not.toHaveBeenCalled();
  });

  it("BMQ-027: tolerates a null media query", () => {
    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(null, listener);

    expect(cleanup).not.toThrow();

    expect(listener).not.toHaveBeenCalled();
  });

  it("BMQ-028: keeps independent subscriptions isolated", () => {
    const media = createMediaQuery();

    const first = vi.fn();

    const second = vi.fn();

    const cleanupFirst = subscribeToMediaQuery(media.query, first);

    const cleanupSecond = subscribeToMediaQuery(media.query, second);

    cleanupFirst();

    media.emit();

    expect(first).not.toHaveBeenCalled();

    expect(second).toHaveBeenCalledTimes(1);

    cleanupSecond();
  });

  it("BMQ-029: supports subscription recovery after cleanup", () => {
    const media = createMediaQuery();

    const listener = vi.fn();

    const firstCleanup = subscribeToMediaQuery(media.query, listener);

    firstCleanup();

    const secondCleanup = subscribeToMediaQuery(media.query, listener);

    media.emit();

    expect(listener).toHaveBeenCalledTimes(1);

    secondCleanup();
  });

  it("BMQ-030: falls back when modern removal is unavailable", () => {
    const media = createMediaQuery();

    Object.defineProperty(media.query, "removeEventListener", {
      value: undefined,
    });

    const listener = vi.fn();

    const cleanup = subscribeToMediaQuery(media.query, listener);

    expect(media.addEventListener).not.toHaveBeenCalled();

    expect(media.addListener).toHaveBeenCalledTimes(1);

    media.emit();

    expect(listener).toHaveBeenCalledTimes(1);

    cleanup();
  });
});
