/* @vitest-environment jsdom */

import { StrictMode } from "react";

import { act, cleanup, render, screen } from "@testing-library/react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useViewportAnimation } from "@/hooks/useViewportAnimation";

vi.mock("@/hooks/useHydrated", () => ({
  useHydrated: () => true,
}));

vi.mock("@/hooks/useAnimation", () => ({
  useAnimation: () => ({
    animationsEnabled: true,

    shouldReduceMotion: false,
  }),
}));

const faults = {
  intersectionConstructor: false,

  intersectionObserve: false,

  intersectionDisconnect: false,

  resizeConstructor: false,

  resizeObserve: false,

  resizeDisconnect: false,
};

class IntersectionObserverMock {
  static instances: IntersectionObserverMock[] = [];

  readonly observe = vi.fn(() => {
    if (faults.intersectionObserve) {
      throw new Error("IntersectionObserver.observe failed");
    }
  });

  readonly disconnect = vi.fn(() => {
    if (faults.intersectionDisconnect) {
      throw new Error("IntersectionObserver.disconnect failed");
    }
  });

  readonly unobserve = vi.fn();

  readonly takeRecords = vi.fn(() => []);

  constructor(
    readonly callback: IntersectionObserverCallback,

    readonly options?: IntersectionObserverInit,
  ) {
    if (faults.intersectionConstructor) {
      throw new Error("IntersectionObserver constructor failed");
    }

    IntersectionObserverMock.instances.push(this);
  }

  emit(target: Element, ratio = 1): void {
    const entry = {
      target,

      intersectionRatio: ratio,

      isIntersecting: true,
    } as IntersectionObserverEntry;

    this.callback(
      [entry],

      this as unknown as IntersectionObserver,
    );
  }
}

class ResizeObserverMock {
  static instances: ResizeObserverMock[] = [];

  readonly observe = vi.fn(() => {
    if (faults.resizeObserve) {
      throw new Error("ResizeObserver.observe failed");
    }
  });

  readonly disconnect = vi.fn(() => {
    if (faults.resizeDisconnect) {
      throw new Error("ResizeObserver.disconnect failed");
    }
  });

  readonly unobserve = vi.fn();

  constructor(readonly callback: ResizeObserverCallback) {
    if (faults.resizeConstructor) {
      throw new Error("ResizeObserver constructor failed");
    }

    ResizeObserverMock.instances.push(this);
  }

  emit(): void {
    this.callback(
      [],

      this as unknown as ResizeObserver,
    );
  }
}

let elementWidth = 500;

let elementHeight = 400;

const browserCleanups: Array<() => void> = [];

function createBounds(): DOMRect {
  return {
    x: 0,

    y: 0,

    top: 0,

    left: 0,

    right: elementWidth,

    bottom: elementHeight,

    width: elementWidth,

    height: elementHeight,

    toJSON: () => ({
      width: elementWidth,

      height: elementHeight,
    }),
  } as DOMRect;
}

function latestIntersectionObserver() {
  const observer = IntersectionObserverMock.instances.at(-1);

  if (!observer) {
    throw new Error("IntersectionObserver was not created");
  }

  return observer;
}

function latestResizeObserver() {
  const observer = ResizeObserverMock.instances.at(-1);

  if (!observer) {
    throw new Error("ResizeObserver was not created");
  }

  return observer;
}

function Harness() {
  const { elementRef, canAnimate } = useViewportAnimation<HTMLDivElement>();

  return (
    <div
      ref={elementRef}
      data-testid="reveal"
      data-animation-enabled={canAnimate}
      style={{
        animationName: "portfolio-reveal-up",

        animationDuration: "0.6s",

        animationDelay: "0.2s",
      }}
    >
      <p>Essential portfolio content</p>

      <button type="button">Focus target</button>
    </div>
  );
}

function getReveal(): HTMLElement {
  return screen.getByTestId("reveal");
}

function expectComplete(): void {
  expect(getReveal().dataset.animationState).toBe("complete");
}

function expectContentAvailable(): void {
  const content = screen.getByText("Essential portfolio content");

  expect(content.isConnected).toBe(true);

  expect(content.closest("[hidden]")).toBeNull();

  expect(content.closest('[aria-hidden="true"]')).toBeNull();

  const button = screen.getByRole("button", {
    name: "Focus target",
  }) as HTMLButtonElement;

  expect(button.disabled).toBe(false);
}

function activate(): void {
  const observer = latestIntersectionObserver();

  act(() => {
    observer.emit(getReveal());
  });
}

beforeEach(() => {
  vi.useFakeTimers();

  Object.assign(faults, {
    intersectionConstructor: false,

    intersectionObserve: false,

    intersectionDisconnect: false,

    resizeConstructor: false,

    resizeObserve: false,

    resizeDisconnect: false,
  });

  IntersectionObserverMock.instances = [];

  ResizeObserverMock.instances = [];

  elementWidth = 500;

  elementHeight = 400;

  vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);

  vi.stubGlobal("ResizeObserver", ResizeObserverMock);

  vi.stubGlobal("innerWidth", 1000);

  vi.stubGlobal("innerHeight", 800);

  vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1000);

  vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(800);

  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(createBounds);

  document.documentElement.dataset.motion = "full";

  const originalAdd = window.addEventListener.bind(window);

  const originalRemove = window.removeEventListener.bind(window);

  vi.spyOn(window, "addEventListener").mockImplementation(
    (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) => {
      originalAdd(type, listener, options);

      if (type === "resize") {
        browserCleanups.push(() => {
          originalRemove(type, listener, options);
        });
      }
    },
  );
});

afterEach(() => {
  try {
    cleanup();
  } finally {
    for (const dispose of browserCleanups.splice(0)) {
      dispose();
    }

    vi.clearAllTimers();

    vi.useRealTimers();

    vi.restoreAllMocks();

    vi.unstubAllGlobals();

    delete document.documentElement.dataset.motion;
  }
});

describe("IntersectionObserver resilience", () => {
  it("AOR-001: completes when observer construction fails", () => {
    faults.intersectionConstructor = true;

    expect(() => {
      render(<Harness />);
    }).not.toThrow();

    expectComplete();

    expectContentAvailable();
  });

  it("AOR-002: completes when observe fails", () => {
    faults.intersectionObserve = true;

    render(<Harness />);

    expectComplete();

    expectContentAvailable();

    expect(latestIntersectionObserver().disconnect).toHaveBeenCalled();
  });

  it("AOR-003: continues when intersection disconnection fails", () => {
    render(<Harness />);

    const resizeObserver = latestResizeObserver();

    faults.intersectionDisconnect = true;

    expect(activate).not.toThrow();

    expect(resizeObserver.disconnect).toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expectComplete();

    expectContentAvailable();
  });
});

describe("ResizeObserver resilience", () => {
  it("AOR-004: survives ResizeObserver constructor failure", () => {
    faults.resizeConstructor = true;

    expect(() => {
      render(<Harness />);
    }).not.toThrow();

    expectContentAvailable();

    activate();

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expectComplete();
  });

  it("AOR-005: survives ResizeObserver observation failure", () => {
    faults.resizeObserve = true;

    render(<Harness />);

    expectContentAvailable();

    expect(latestResizeObserver().disconnect).toHaveBeenCalled();

    activate();

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expectComplete();
  });

  it("AOR-006: survives ResizeObserver disconnection failure", () => {
    render(<Harness />);

    faults.resizeDisconnect = true;

    expect(activate).not.toThrow();

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expectComplete();

    expectContentAvailable();
  });

  it("retains window resize adaptation when ResizeObserver fails", () => {
    faults.resizeConstructor = true;

    render(<Harness />);

    const initial = latestIntersectionObserver();

    elementHeight = 12000;

    act(() => {
      window.dispatchEvent(new Event("resize"));
    });

    const replacement = latestIntersectionObserver();

    expect(replacement).not.toBe(initial);

    expect(replacement.options?.threshold).toBeLessThan(0.15);
  });
});

describe("Observer recovery and cleanup", () => {
  it("AOR-007: completes after observer recreation failure", () => {
    render(<Harness />);

    const initial = latestIntersectionObserver();

    faults.intersectionConstructor = true;

    elementHeight = 12000;

    act(() => {
      latestResizeObserver().emit();
    });

    expectComplete();

    expect(initial.disconnect).toHaveBeenCalled();

    expectContentAvailable();
  });

  it("completes when a replacement observer cannot observe", () => {
    render(<Harness />);

    faults.intersectionObserve = true;

    elementHeight = 12000;

    act(() => {
      latestResizeObserver().emit();
    });

    expectComplete();

    expectContentAvailable();
  });

  it("AOR-008: releases resources after partial initialization", () => {
    faults.intersectionObserve = true;

    render(<Harness />);

    expectComplete();

    expect(latestIntersectionObserver().disconnect).toHaveBeenCalled();

    expect(ResizeObserverMock.instances).toHaveLength(0);

    expect(vi.getTimerCount()).toBe(0);
  });

  it("AOR-009: retains essential content after observer failure", () => {
    faults.intersectionConstructor = true;

    render(<Harness />);

    expectContentAvailable();

    expectComplete();
  });

  it("AOR-010: retains keyboard focus after observer failure", () => {
    faults.intersectionObserve = true;

    render(<Harness />);

    const button = screen.getByRole("button", {
      name: "Focus target",
    });

    act(() => {
      button.focus();
    });

    expect(document.activeElement).toBe(button);

    expectComplete();
  });

  it("AOR-011: ignores stale callbacks after observer failure", () => {
    faults.intersectionObserve = true;

    render(<Harness />);

    const observer = latestIntersectionObserver();

    expectComplete();

    act(() => {
      observer.emit(getReveal());
    });

    expectComplete();

    expect(vi.getTimerCount()).toBe(0);
  });

  it("AOR-012: safely unmounts after partial initialization", () => {
    faults.intersectionObserve = true;

    const view = render(<Harness />);

    expect(view.unmount).not.toThrow();

    expect(vi.getTimerCount()).toBe(0);
  });

  it("safely unmounts when both observer disconnect methods fail", () => {
    const view = render(<Harness />);

    const intersection = latestIntersectionObserver();

    const resize = latestResizeObserver();

    faults.intersectionDisconnect = true;

    faults.resizeDisconnect = true;

    expect(view.unmount).not.toThrow();

    expect(intersection.disconnect).toHaveBeenCalled();

    expect(resize.disconnect).toHaveBeenCalled();

    expect(vi.getTimerCount()).toBe(0);
  });

  it("removes window resize listeners despite observer cleanup failures", () => {
    const removeSpy = vi.spyOn(window, "removeEventListener");

    const view = render(<Harness />);

    faults.intersectionDisconnect = true;

    faults.resizeDisconnect = true;

    view.unmount();

    expect(removeSpy).toHaveBeenCalledWith(
      "resize",

      expect.any(Function),
    );
  });

  it("AOR-013: supports React Strict Mode observer cleanup", () => {
    const view = render(
      <StrictMode>
        <Harness />
      </StrictMode>,
    );

    expectContentAvailable();

    view.unmount();

    for (const observer of IntersectionObserverMock.instances) {
      expect(observer.disconnect).toHaveBeenCalled();
    }

    for (const observer of ResizeObserverMock.instances) {
      expect(observer.disconnect).toHaveBeenCalled();
    }

    expect(vi.getTimerCount()).toBe(0);
  });

  it("supports Strict Mode when observer initialization fails", () => {
    faults.intersectionConstructor = true;

    const view = render(
      <StrictMode>
        <Harness />
      </StrictMode>,
    );

    expectComplete();

    expectContentAvailable();

    expect(view.unmount).not.toThrow();
  });
});
