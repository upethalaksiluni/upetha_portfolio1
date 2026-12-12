/* @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReactNode } from "react";

import { ANIMATION_CONFIG, ANIMATION_INITIALIZATION_SCRIPT } from "@/config/animation.config";

import AnimationProvider from "@/components/providers/AnimationProvider";

import { useAnimation } from "@/hooks/useAnimation";

import {
  getAnimationPreference,
  getResolvedMotion,
  getServerAnimationPreference,
  getServerResolvedMotion,
  resolveMotion,
  setAnimationPreference,
  subscribeToAnimation,
} from "@/lib/animation/animation-store";

import type { AnimationPreference } from "@/types/animation";

const motionCapture = vi.hoisted(() => ({
  config: vi.fn(),
}));

interface MockMotionConfigProps {
  readonly children?: ReactNode;
  readonly reducedMotion?: string;
  readonly transition?: unknown;
}

vi.mock("motion/react", () => ({
  MotionConfig: ({ children, reducedMotion, transition }: MockMotionConfigProps) => {
    motionCapture.config({
      reducedMotion,
      transition,
    });

    return <>{children}</>;
  },
}));

const { storageKey, preferenceAttribute, motionAttribute, mediaQuery, changeEvent } =
  ANIMATION_CONFIG;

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

  const query = {
    get matches() {
      return matches;
    },

    media: mediaQuery,

    onchange: null,

    addEventListener,

    removeEventListener,

    addListener: vi.fn(),

    removeListener: vi.fn(),

    dispatchEvent: (event: Event) => target.dispatchEvent(event),
  } as unknown as MediaQueryList;

  const matchMedia = vi.fn(() => query);

  function setMatches(nextMatches: boolean): void {
    matches = nextMatches;

    target.dispatchEvent(new Event("change"));
  }

  return {
    query,
    matchMedia,
    setMatches,
    addEventListener,
    removeEventListener,
  };
}

type MediaQueryMock = ReturnType<typeof createMediaQuery>;

let media: MediaQueryMock;

const subscriptions: Array<() => void> = [];

function subscribe(listener = vi.fn()) {
  const unsubscribe = subscribeToAnimation(listener);

  subscriptions.push(unsubscribe);

  return {
    listener,
    unsubscribe,
  };
}

function setRootPreference(preference: string): void {
  document.documentElement.setAttribute(preferenceAttribute, preference);
}

function expectRootState(preference: string, motion: string): void {
  expect(document.documentElement.getAttribute(preferenceAttribute)).toBe(preference);

  expect(document.documentElement.getAttribute(motionAttribute)).toBe(motion);
}

function dispatchStorageChange(
  key: string | null,
  newValue: string | null,
  storageArea: Storage = window.localStorage,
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

function runInitialization(): void {
  const initialize = new Function("window", "document", ANIMATION_INITIALIZATION_SCRIPT);

  initialize(window, document);
}

function AnimationConsumer() {
  const { preference, shouldReduceMotion, animationsEnabled, setPreference } = useAnimation();

  return (
    <div>
      <output data-testid="preference">{preference}</output>

      <output data-testid="reduced">{String(shouldReduceMotion)}</output>

      <output data-testid="enabled">{String(animationsEnabled)}</output>

      <button type="button" onClick={() => setPreference("system")}>
        Use system
      </button>

      <button type="button" onClick={() => setPreference("reduced")}>
        Use reduced
      </button>

      <button type="button" onClick={() => setPreference("disabled")}>
        Disable animations
      </button>
    </div>
  );
}

function renderProvider() {
  return render(
    <AnimationProvider>
      <AnimationConsumer />
    </AnimationProvider>,
  );
}

function expectConsumerState(
  preference: AnimationPreference,
  reduced: boolean,
  enabled: boolean,
): void {
  expect(screen.getByTestId("preference").textContent).toBe(preference);

  expect(screen.getByTestId("reduced").textContent).toBe(String(reduced));

  expect(screen.getByTestId("enabled").textContent).toBe(String(enabled));
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();

  document.documentElement.removeAttribute(preferenceAttribute);

  document.documentElement.removeAttribute(motionAttribute);

  media = createMediaQuery();

  vi.stubGlobal("matchMedia", media.matchMedia);

  motionCapture.config.mockClear();
});

afterEach(() => {
  cleanup();

  for (const unsubscribe of subscriptions.splice(0)) {
    unsubscribe();
  }

  vi.restoreAllMocks();
  vi.unstubAllGlobals();

  window.localStorage.clear();
  window.sessionStorage.clear();

  document.documentElement.removeAttribute(preferenceAttribute);

  document.documentElement.removeAttribute(motionAttribute);
});

describe("Animation motion resolution", () => {
  it.each([
    ["system", false, "full"],
    ["system", true, "reduced"],
    ["reduced", false, "reduced"],
    ["reduced", true, "reduced"],
    ["disabled", false, "disabled"],
    ["disabled", true, "disabled"],
  ] as const)("resolves %s with system reduced=%s to %s", (preference, systemReduced, expected) => {
    expect(resolveMotion(preference, systemReduced)).toBe(expected);
  });

  it("provides a deterministic server preference", () => {
    expect(getServerAnimationPreference()).toBe("system");
  });

  it("provides a conservative server motion snapshot", () => {
    expect(getServerResolvedMotion()).toBe("reduced");
  });

  it("uses the default preference when the root attribute is missing", () => {
    expect(getAnimationPreference()).toBe("system");
  });

  it("uses the default preference when the root attribute is invalid", () => {
    setRootPreference("invalid");

    expect(getAnimationPreference()).toBe("system");
  });

  it.each(["system", "reduced", "disabled"] as const)(
    "reads the %s preference from the root",
    (preference) => {
      setRootPreference(preference);

      expect(getAnimationPreference()).toBe(preference);
    },
  );

  it("reads the current system motion preference", () => {
    expect(getResolvedMotion()).toBe("full");

    media.setMatches(true);

    expect(getResolvedMotion()).toBe("reduced");

    expect(media.matchMedia).toHaveBeenCalledWith(mediaQuery);
  });
});

describe("Animation preference persistence", () => {
  it.each([
    ["system", "full"],
    ["reduced", "reduced"],
    ["disabled", "disabled"],
  ] as const)("persists the %s preference", (preference, motion) => {
    setAnimationPreference(preference);

    expectRootState(preference, motion);

    expect(window.localStorage.getItem(storageKey)).toBe(preference);

    expect(getAnimationPreference()).toBe(preference);

    expect(getResolvedMotion()).toBe(motion);
  });

  it("preserves disabled motion when the system prefers reduced motion", () => {
    media.setMatches(true);

    setAnimationPreference("disabled");

    expectRootState("disabled", "disabled");
  });

  it("ignores invalid preference values", () => {
    setAnimationPreference("reduced");

    const { listener } = subscribe();

    setAnimationPreference("invalid" as AnimationPreference);

    expectRootState("reduced", "reduced");

    expect(window.localStorage.getItem(storageKey)).toBe("reduced");

    expect(listener).not.toHaveBeenCalled();
  });

  it("dispatches the configured preference change event", () => {
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");

    setAnimationPreference("reduced");

    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: changeEvent,
      }),
    );
  });

  it("continues when storage writes fail", () => {
    const { listener } = subscribe();

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage unavailable", "QuotaExceededError");
    });

    expect(() => {
      setAnimationPreference("disabled");
    }).not.toThrow();

    expectRootState("disabled", "disabled");

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("continues when accessing local storage throws", () => {
    const { listener } = subscribe();

    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Storage access denied", "SecurityError");
    });

    expect(() => {
      setAnimationPreference("reduced");
    }).not.toThrow();

    expectRootState("reduced", "reduced");

    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("Animation store subscriptions", () => {
  it("initializes root motion attributes on subscription", () => {
    subscribe();

    expectRootState("system", "full");
  });

  it("registers the configured system media query", () => {
    subscribe();

    expect(media.matchMedia).toHaveBeenCalledWith(mediaQuery);

    expect(media.addEventListener).toHaveBeenCalledWith("change", expect.any(Function));
  });

  it("notifies a subscriber after preference changes", () => {
    const { listener } = subscribe();

    setAnimationPreference("reduced");

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("notifies multiple independent subscribers", () => {
    const first = subscribe();
    const second = subscribe();

    setAnimationPreference("disabled");

    expect(first.listener).toHaveBeenCalledTimes(1);

    expect(second.listener).toHaveBeenCalledTimes(1);
  });

  it("shares one media query listener across subscribers", () => {
    subscribe();
    subscribe();
    subscribe();

    expect(media.addEventListener).toHaveBeenCalledTimes(1);
  });

  it("supports separate subscriptions using the same callback", () => {
    const listener = vi.fn();

    const first = subscribe(listener);

    subscribe(listener);

    setAnimationPreference("reduced");

    expect(listener).toHaveBeenCalledTimes(2);

    listener.mockClear();

    first.unsubscribe();

    setAnimationPreference("disabled");

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("stops notifying an unsubscribed listener", () => {
    const first = subscribe();
    const second = subscribe();

    first.unsubscribe();

    setAnimationPreference("reduced");

    expect(first.listener).not.toHaveBeenCalled();

    expect(second.listener).toHaveBeenCalledTimes(1);
  });

  it("retains browser listeners while subscribers remain", () => {
    const first = subscribe();

    subscribe();

    first.unsubscribe();

    expect(media.removeEventListener).not.toHaveBeenCalled();
  });

  it("removes browser listeners after the final unsubscribe", () => {
    const removeSpy = vi.spyOn(window, "removeEventListener");

    const first = subscribe();
    const second = subscribe();

    first.unsubscribe();
    second.unsubscribe();

    expect(media.removeEventListener).toHaveBeenCalledWith("change", expect.any(Function));

    expect(removeSpy).toHaveBeenCalledWith(changeEvent, expect.any(Function));

    expect(removeSpy).toHaveBeenCalledWith("storage", expect.any(Function));
  });

  it("supports repeated unsubscribe calls safely", () => {
    const subscription = subscribe();

    subscription.unsubscribe();
    subscription.unsubscribe();

    expect(media.removeEventListener).toHaveBeenCalledTimes(1);
  });

  it("reattaches listeners when a new subscription begins", () => {
    const first = subscribe();

    first.unsubscribe();

    const second = subscribe();

    expect(media.addEventListener).toHaveBeenCalledTimes(2);

    setAnimationPreference("reduced");

    expect(second.listener).toHaveBeenCalledTimes(1);
  });

  it("ignores system changes after all subscribers leave", () => {
    const subscription = subscribe();

    subscription.unsubscribe();

    media.setMatches(true);

    expect(subscription.listener).not.toHaveBeenCalled();

    expectRootState("system", "full");
  });
});

describe("System motion synchronization", () => {
  it("updates system motion to reduced", () => {
    const { listener } = subscribe();

    media.setMatches(true);

    expectRootState("system", "reduced");

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("restores full motion when the system preference changes", () => {
    subscribe();

    media.setMatches(true);
    media.setMatches(false);

    expectRootState("system", "full");
  });

  it("preserves explicit reduced motion across system changes", () => {
    setAnimationPreference("reduced");

    subscribe();

    media.setMatches(true);
    media.setMatches(false);

    expectRootState("reduced", "reduced");
  });

  it("preserves disabled motion across system changes", () => {
    setAnimationPreference("disabled");

    subscribe();

    media.setMatches(true);
    media.setMatches(false);

    expectRootState("disabled", "disabled");
  });

  it("does not rewrite storage after system changes", () => {
    subscribe();

    const writeSpy = vi.spyOn(Storage.prototype, "setItem");

    media.setMatches(true);

    expect(writeSpy).not.toHaveBeenCalled();
  });
});

describe("Cross-document storage synchronization", () => {
  it.each([
    ["system", "full"],
    ["reduced", "reduced"],
    ["disabled", "disabled"],
  ] as const)("synchronizes the %s preference", (preference, motion) => {
    const { listener } = subscribe();

    dispatchStorageChange(storageKey, preference);

    expectRootState(preference, motion);

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("ignores unrelated storage keys", () => {
    const { listener } = subscribe();

    dispatchStorageChange("unrelated-key", "disabled");

    expectRootState("system", "full");

    expect(listener).not.toHaveBeenCalled();
  });

  it("ignores session storage changes", () => {
    const { listener } = subscribe();

    dispatchStorageChange(storageKey, "disabled", window.sessionStorage);

    expectRootState("system", "full");

    expect(listener).not.toHaveBeenCalled();
  });

  it("restores the default when the preference is removed", () => {
    setAnimationPreference("disabled");

    subscribe();

    dispatchStorageChange(storageKey, null);

    expectRootState("system", "full");
  });

  it("restores the default when storage is cleared", () => {
    setAnimationPreference("reduced");

    subscribe();

    dispatchStorageChange(null, null);

    expectRootState("system", "full");
  });

  it("restores the default for invalid stored preferences", () => {
    setAnimationPreference("disabled");

    subscribe();

    dispatchStorageChange(storageKey, "invalid");

    expectRootState("system", "full");
  });

  it("does not rewrite storage after receiving storage events", () => {
    subscribe();

    const writeSpy = vi.spyOn(Storage.prototype, "setItem");

    dispatchStorageChange(storageKey, "reduced");

    expect(writeSpy).not.toHaveBeenCalled();
  });

  it("ignores storage events when storage access is denied", () => {
    const { listener } = subscribe();

    const storage = window.localStorage;

    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Storage access denied", "SecurityError");
    });

    expect(() => {
      dispatchStorageChange(storageKey, "disabled", storage);
    }).not.toThrow();

    expectRootState("system", "full");

    expect(listener).not.toHaveBeenCalled();
  });
});

describe("Animation initialization script", () => {
  it("initializes full motion without stored preferences", () => {
    runInitialization();

    expectRootState("system", "full");
  });

  it("respects the initial system reduced-motion preference", () => {
    media.setMatches(true);

    runInitialization();

    expectRootState("system", "reduced");
  });

  it.each([
    ["system", "full"],
    ["reduced", "reduced"],
    ["disabled", "disabled"],
  ] as const)("restores the stored %s preference", (preference, motion) => {
    window.localStorage.setItem(storageKey, preference);

    runInitialization();

    expectRootState(preference, motion);
  });

  it("preserves disabled motion over the system preference", () => {
    media.setMatches(true);

    window.localStorage.setItem(storageKey, "disabled");

    runInitialization();

    expectRootState("disabled", "disabled");
  });

  it("ignores invalid stored preferences", () => {
    window.localStorage.setItem(storageKey, "invalid");

    runInitialization();

    expectRootState("system", "full");
  });

  it("continues when reading stored preferences fails", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Storage unavailable", "SecurityError");
    });

    expect(runInitialization).not.toThrow();

    expectRootState("system", "full");
  });

  it("continues when accessing local storage fails", () => {
    media.setMatches(true);

    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Storage access denied", "SecurityError");
    });

    expect(runInitialization).not.toThrow();

    expectRootState("system", "reduced");
  });

  it("does not modify persistent storage during initialization", () => {
    const writeSpy = vi.spyOn(Storage.prototype, "setItem");

    runInitialization();

    expect(writeSpy).not.toHaveBeenCalled();
  });
});

describe("Animation provider integration", () => {
  it("provides the initial full-motion state", () => {
    renderProvider();

    expectConsumerState("system", false, true);
  });

  it("provides the initial reduced-motion state", () => {
    media.setMatches(true);

    renderProvider();

    expectConsumerState("system", true, true);
  });

  it("provides the initial disabled-motion state", () => {
    setAnimationPreference("disabled");

    renderProvider();

    expectConsumerState("disabled", true, false);
  });

  it("updates the consumer after selecting reduced motion", () => {
    renderProvider();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Use reduced",
      }),
    );

    expectConsumerState("reduced", true, true);

    expectRootState("reduced", "reduced");

    expect(window.localStorage.getItem(storageKey)).toBe("reduced");
  });

  it("updates the consumer after disabling animations", () => {
    renderProvider();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Disable animations",
      }),
    );

    expectConsumerState("disabled", true, false);
  });

  it("restores the system preference", () => {
    setAnimationPreference("disabled");

    renderProvider();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Use system",
      }),
    );

    expectConsumerState("system", false, true);
  });

  it("reacts to system media query changes", () => {
    renderProvider();

    act(() => {
      media.setMatches(true);
    });

    expectConsumerState("system", true, true);

    act(() => {
      media.setMatches(false);
    });

    expectConsumerState("system", false, true);
  });

  it("reacts to external storage events", () => {
    renderProvider();

    act(() => {
      dispatchStorageChange(storageKey, "disabled");
    });

    expectConsumerState("disabled", true, false);
  });

  it("remains usable when preference persistence fails", () => {
    renderProvider();

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage unavailable", "QuotaExceededError");
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Use reduced",
      }),
    );

    expectConsumerState("reduced", true, true);
  });

  it("configures Motion for full motion", () => {
    renderProvider();

    expect(motionCapture.config).toHaveBeenLastCalledWith({
      reducedMotion: "user",
      transition: {
        duration: 0.25,
        ease: [0.16, 1, 0.3, 1],
      },
    });
  });

  it("configures Motion for reduced motion", () => {
    setAnimationPreference("reduced");

    renderProvider();

    expect(motionCapture.config).toHaveBeenLastCalledWith({
      reducedMotion: "always",
      transition: {
        duration: 0,
        ease: [0.16, 1, 0.3, 1],
      },
    });
  });

  it("configures Motion for disabled motion", () => {
    setAnimationPreference("disabled");

    renderProvider();

    expect(motionCapture.config).toHaveBeenLastCalledWith({
      reducedMotion: "always",
      transition: {
        duration: 0,
        ease: [0.16, 1, 0.3, 1],
      },
    });
  });

  it("shares one media listener across provider subscriptions", () => {
    renderProvider();

    expect(media.addEventListener).toHaveBeenCalledTimes(1);
  });

  it("removes provider subscriptions on unmount", () => {
    const view = renderProvider();

    view.unmount();

    expect(media.removeEventListener).toHaveBeenCalledTimes(1);
  });

  it("rejects useAnimation outside its provider", () => {
    expect(() => {
      render(<AnimationConsumer />);
    }).toThrow("useAnimation must be used within an AnimationProvider.");
  });
});
