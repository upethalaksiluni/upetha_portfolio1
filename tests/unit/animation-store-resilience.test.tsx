/* @vitest-environment jsdom */

import { StrictMode } from "react";

import type { ReactNode } from "react";

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ANIMATION_CONFIG, ANIMATION_INITIALIZATION_SCRIPT } from "@/config/animation.config";

import AnimationProvider from "@/components/providers/AnimationProvider";

import { useAnimation } from "@/hooks/useAnimation";

import type { AnimationPreference } from "@/types/animation";

vi.mock("motion/react", () => ({
  MotionConfig: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));

const { storageKey, preferenceAttribute, motionAttribute, mediaQuery, changeEvent } =
  ANIMATION_CONFIG;

type AnimationStore = typeof import("@/lib/animation/animation-store");

let store: AnimationStore;

const subscriptions: Array<() => void> = [];

const browserCleanups: Array<() => void> = [];

function unavailable(): never {
  throw new Error("Simulated browser API failure");
}

function createMediaQuery(initialMatches = false) {
  let matches = initialMatches;

  const target = new EventTarget();

  const addEventListener = vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
    target.addEventListener(type, listener);
  });

  const removeEventListener = vi.fn(
    (type: string, listener: EventListenerOrEventListenerObject) => {
      target.removeEventListener(type, listener);
    },
  );

  const addListener = vi.fn((listener: EventListener) => {
    target.addEventListener("change", listener);
  });

  const removeListener = vi.fn((listener: EventListener) => {
    target.removeEventListener("change", listener);
  });

  const query = {
    get matches() {
      return matches;
    },

    media: mediaQuery,

    onchange: null,

    addEventListener,

    removeEventListener,

    addListener,

    removeListener,

    dispatchEvent: (event: Event) => target.dispatchEvent(event),
  };

  return {
    query,

    addEventListener,

    removeEventListener,

    addListener,

    removeListener,

    setMatches(value: boolean) {
      matches = value;

      target.dispatchEvent(new Event("change"));
    },
  };
}

function installMediaQuery(query: unknown): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => query),
  );
}

function installMissingMediaQuery(): void {
  vi.stubGlobal("matchMedia", undefined);
}

function installThrowingMediaQuery(): void {
  vi.stubGlobal("matchMedia", vi.fn(unavailable));
}

function expectRootState(preference: AnimationPreference, motion: string): void {
  expect(document.documentElement.getAttribute(preferenceAttribute)).toBe(preference);

  expect(document.documentElement.getAttribute(motionAttribute)).toBe(motion);
}

function runInitialization(): void {
  const initialize = new Function("window", "document", ANIMATION_INITIALIZATION_SCRIPT);

  initialize(window, document);
}

function subscribe(listener = vi.fn()) {
  const unsubscribe = store.subscribeToAnimation(listener);

  subscriptions.push(unsubscribe);

  return {
    listener,
    unsubscribe,
  };
}

function Consumer() {
  const { preference, shouldReduceMotion, animationsEnabled, setPreference } = useAnimation();

  return (
    <div>
      <output data-testid="preference">{preference}</output>

      <output data-testid="reduced">{String(shouldReduceMotion)}</output>

      <output data-testid="enabled">{String(animationsEnabled)}</output>

      <button type="button" onClick={() => setPreference("disabled")}>
        Disable animations
      </button>

      <button type="button" onClick={() => setPreference("system")}>
        Use system
      </button>
    </div>
  );
}

function expectConsumer(preference: string, reduced: boolean, enabled: boolean): void {
  expect(screen.getByTestId("preference").textContent).toBe(preference);

  expect(screen.getByTestId("reduced").textContent).toBe(String(reduced));

  expect(screen.getByTestId("enabled").textContent).toBe(String(enabled));
}

beforeEach(async () => {
  vi.resetModules();

  store = await import("@/lib/animation/animation-store");

  window.localStorage.clear();

  document.documentElement.removeAttribute(preferenceAttribute);

  document.documentElement.removeAttribute(motionAttribute);

  const media = createMediaQuery();

  installMediaQuery(media.query);

  const originalAdd = window.addEventListener.bind(window);

  const originalRemove = window.removeEventListener.bind(window);

  vi.spyOn(window, "addEventListener").mockImplementation(
    (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) => {
      originalAdd(type, listener, options);

      if (type === changeEvent || type === "storage") {
        browserCleanups.push(() => {
          originalRemove(type, listener, options);
        });
      }
    },
  );
});

afterEach(() => {
  const errors: unknown[] = [];

  try {
    cleanup();
  } catch (error) {
    errors.push(error);
  }

  for (const unsubscribe of subscriptions.splice(0)) {
    try {
      unsubscribe();
    } catch (error) {
      errors.push(error);
    }
  }

  for (const dispose of browserCleanups.splice(0)) {
    dispose();
  }

  vi.restoreAllMocks();

  vi.unstubAllGlobals();

  window.localStorage.clear();

  document.documentElement.removeAttribute(preferenceAttribute);

  document.documentElement.removeAttribute(motionAttribute);

  expect(errors).toEqual([]);
});

describe("Animation store browser API resilience", () => {
  it("ASR-001: falls back when matchMedia is missing", () => {
    installMissingMediaQuery();

    expect(store.getResolvedMotion()).toBe("reduced");
  });

  it("ASR-002: falls back when matchMedia throws", () => {
    installThrowingMediaQuery();

    expect(store.getResolvedMotion()).toBe("reduced");
  });

  it.each([null, undefined, {}, { matches: "invalid" }])(
    "ASR-003: handles invalid media query result %j",
    (result) => {
      installMediaQuery(result);

      expect(store.getResolvedMotion()).toBe("reduced");
    },
  );

  it("ASR-004: subscribes without modern listener methods", () => {
    installMediaQuery({
      matches: false,
      media: mediaQuery,
    });

    expect(() => subscribe()).not.toThrow();

    store.setAnimationPreference("disabled");

    expectRootState("disabled", "disabled");
  });

  it("ASR-005: supports legacy media query listeners", () => {
    const media = createMediaQuery();

    installMediaQuery({
      get matches() {
        return media.query.matches;
      },

      addListener: media.addListener,

      removeListener: media.removeListener,
    });

    const subscription = subscribe();

    expect(media.addListener).toHaveBeenCalledTimes(1);

    media.setMatches(true);

    expectRootState("system", "reduced");

    expect(subscription.listener).toHaveBeenCalled();

    subscription.unsubscribe();

    expect(media.removeListener).toHaveBeenCalledTimes(1);
  });

  it("ASR-006: survives listener registration failure", () => {
    const media = createMediaQuery();

    media.addEventListener.mockImplementation(unavailable);

    media.addListener.mockImplementation(unavailable);

    installMediaQuery(media.query);

    const subscription = subscribe();

    store.setAnimationPreference("disabled");

    expectRootState("disabled", "disabled");

    expect(subscription.listener).toHaveBeenCalled();
  });

  it("ASR-007: completes cleanup after listener removal failure", () => {
    const media = createMediaQuery();

    media.removeEventListener.mockImplementation(unavailable);

    media.removeListener.mockImplementation(unavailable);

    installMediaQuery(media.query);

    const subscription = subscribe();

    expect(subscription.unsubscribe).not.toThrow();

    subscription.listener.mockClear();

    store.setAnimationPreference("disabled");

    expect(subscription.listener).not.toHaveBeenCalled();
  });

  it("ASR-008: supports a new subscription after degraded operation", () => {
    installMissingMediaQuery();

    const first = subscribe();

    first.unsubscribe();

    const media = createMediaQuery();

    installMediaQuery(media.query);

    const second = subscribe();

    store.setAnimationPreference("reduced");

    expect(second.listener).toHaveBeenCalledTimes(1);

    expect(first.listener).not.toHaveBeenCalled();

    expect(media.addEventListener).toHaveBeenCalledTimes(1);
  });

  it("ASR-009: supports multiple subscribers without matchMedia", () => {
    installMissingMediaQuery();

    const first = subscribe();

    const second = subscribe();

    store.setAnimationPreference("disabled");

    expect(first.listener).toHaveBeenCalledTimes(1);

    expect(second.listener).toHaveBeenCalledTimes(1);

    first.unsubscribe();

    store.setAnimationPreference("reduced");

    expect(first.listener).toHaveBeenCalledTimes(1);

    expect(second.listener).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["system", "reduced"],
    ["reduced", "reduced"],
    ["disabled", "disabled"],
  ] as const)("ASR-010: applies %s preference without matchMedia", (preference, motion) => {
    installMissingMediaQuery();

    expect(() => {
      store.setAnimationPreference(preference);
    }).not.toThrow();

    expectRootState(preference, motion);

    expect(window.localStorage.getItem(storageKey)).toBe(preference);

    expect(store.getResolvedMotion()).toBe(motion);
  });

  it("ASR-011: preserves disabled motion during API failure", () => {
    document.documentElement.setAttribute(preferenceAttribute, "disabled");

    installThrowingMediaQuery();

    expect(store.getResolvedMotion()).toBe("disabled");
  });
});

describe("Animation initialization resilience", () => {
  it("ASR-012: initializes without matchMedia", () => {
    installMissingMediaQuery();

    expect(runInitialization).not.toThrow();

    expectRootState("system", "reduced");
  });

  it("ASR-013: initializes when matchMedia throws", () => {
    installThrowingMediaQuery();

    expect(runInitialization).not.toThrow();

    expectRootState("system", "reduced");
  });

  it.each([
    ["reduced", "reduced"],
    ["disabled", "disabled"],
  ] as const)("preserves stored %s preference during API failure", (preference, motion) => {
    window.localStorage.setItem(storageKey, preference);

    installThrowingMediaQuery();

    expect(runInitialization).not.toThrow();

    expectRootState(preference, motion);
  });

  it("handles malformed initialization media query results", () => {
    installMediaQuery({});

    expect(runInitialization).not.toThrow();

    expectRootState("system", "reduced");
  });

  it("does not overwrite persistent preferences during fallback", () => {
    window.localStorage.setItem(storageKey, "disabled");

    installMissingMediaQuery();

    const writeSpy = vi.spyOn(Storage.prototype, "setItem");

    runInitialization();

    expect(writeSpy).not.toHaveBeenCalled();

    expectRootState("disabled", "disabled");
  });
});

describe("Animation provider resilience", () => {
  it("ASR-014: renders when matchMedia is missing", () => {
    installMissingMediaQuery();

    render(
      <AnimationProvider>
        <Consumer />
      </AnimationProvider>,
    );

    expectConsumer("system", true, true);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Disable animations",
      }),
    );

    expectConsumer("disabled", true, false);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Use system",
      }),
    );

    expectConsumer("system", true, true);
  });

  it("renders when matchMedia throws", () => {
    installThrowingMediaQuery();

    render(
      <AnimationProvider>
        <Consumer />
      </AnimationProvider>,
    );

    expectConsumer("system", true, true);
  });

  it("ASR-015: safely unmounts under degraded conditions", () => {
    installMissingMediaQuery();

    const view = render(
      <AnimationProvider>
        <Consumer />
      </AnimationProvider>,
    );

    expect(view.unmount).not.toThrow();
  });

  it("ASR-016: supports the React Strict Mode lifecycle", () => {
    const media = createMediaQuery();

    installMediaQuery(media.query);

    const view = render(
      <StrictMode>
        <AnimationProvider>
          <Consumer />
        </AnimationProvider>
      </StrictMode>,
    );

    expectConsumer("system", false, true);

    act(() => {
      media.setMatches(true);
    });

    expectConsumer("system", true, true);

    view.unmount();

    expect(media.removeEventListener.mock.calls.length).toBe(
      media.addEventListener.mock.calls.length,
    );
  });
});
