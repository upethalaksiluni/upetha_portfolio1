/* @vitest-environment jsdom */

import { act, cleanup, render } from "@testing-library/react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useViewportAnimation } from "@/hooks/useViewportAnimation";

const policy = vi.hoisted(() => ({
  hydrated: true,
  enabled: true,
  reduced: false,
}));

vi.mock("@/hooks/useHydrated", () => ({
  useHydrated: () => policy.hydrated,
}));

vi.mock("@/hooks/useAnimation", () => ({
  useAnimation: () => ({
    animationsEnabled: policy.enabled,
    shouldReduceMotion: policy.reduced,
  }),
}));

class IntersectionObserverMock {
  static instances: IntersectionObserverMock[] = [];

  readonly observe = vi.fn();

  readonly disconnect = vi.fn();

  readonly unobserve = vi.fn();

  readonly takeRecords = vi.fn(() => []);

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    IntersectionObserverMock.instances.push(this);
  }

  emit(target: Element, ratio = 1, intersecting = true): void {
    const entry = {
      target,
      intersectionRatio: ratio,
      isIntersecting: intersecting,
    } as IntersectionObserverEntry;

    this.callback([entry], this as unknown as IntersectionObserver);
  }
}

class ResizeObserverMock {
  static instances: ResizeObserverMock[] = [];

  readonly observe = vi.fn();

  readonly disconnect = vi.fn();

  readonly unobserve = vi.fn();

  constructor(readonly callback: ResizeObserverCallback) {
    ResizeObserverMock.instances.push(this);
  }

  emit(): void {
    this.callback([], this as unknown as ResizeObserver);
  }
}

function createBounds(width: number, height: number): DOMRect {
  return {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({ width, height }),
  } as DOMRect;
}

function latestObserver(): IntersectionObserverMock {
  const observer = IntersectionObserverMock.instances.at(-1);

  if (!observer) {
    throw new Error("IntersectionObserver was not created.");
  }

  return observer;
}

function latestResizeObserver(): ResizeObserverMock {
  const observer = ResizeObserverMock.instances.at(-1);

  if (!observer) {
    throw new Error("ResizeObserver was not created.");
  }

  return observer;
}

function Harness({ threshold = 0.15 }: { threshold?: number }) {
  const { elementRef, canAnimate } = useViewportAnimation<HTMLDivElement>({
    threshold,
  });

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
      <button type="button">Focus target</button>

      <span data-testid="child">Child content</span>
    </div>
  );
}

function emitAnimationEvent(
  element: Element,
  type: "animationend" | "animationcancel",
  animationName = "portfolio-reveal-up",
): void {
  const event = new Event(type, {
    bubbles: true,
  });

  Object.defineProperty(event, "animationName", {
    value: animationName,
  });

  act(() => {
    element.dispatchEvent(event);
  });
}

function activate(element: Element): void {
  act(() => {
    latestObserver().emit(element);
  });
}

beforeEach(() => {
  vi.useFakeTimers();

  policy.hydrated = true;
  policy.enabled = true;
  policy.reduced = false;

  IntersectionObserverMock.instances = [];
  ResizeObserverMock.instances = [];

  vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);

  vi.stubGlobal("ResizeObserver", ResizeObserverMock);

  vi.stubGlobal("innerWidth", 1000);
  vi.stubGlobal("innerHeight", 800);

  vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1000);

  vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(800);

  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(createBounds(500, 400));

  document.documentElement.dataset.motion = "full";
});

afterEach(() => {
  cleanup();

  vi.clearAllTimers();
  vi.useRealTimers();

  vi.restoreAllMocks();
  vi.unstubAllGlobals();

  delete document.documentElement.dataset.motion;
});

describe("Viewport animation lifecycle", () => {
  it("waits for hydration before observing", () => {
    policy.hydrated = false;

    const view = render(<Harness />);

    expect(IntersectionObserverMock.instances).toHaveLength(0);

    expect(view.getByTestId("reveal").dataset.animationEnabled).toBe("false");

    policy.hydrated = true;

    view.rerender(<Harness />);

    expect(IntersectionObserverMock.instances).toHaveLength(1);
  });

  it("observes an eligible hydrated element", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    expect(latestObserver().observe).toHaveBeenCalledWith(element);

    expect(element.dataset.animationEnabled).toBe("true");
  });

  it("does not activate below the threshold", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    act(() => {
      latestObserver().emit(element, 0.1);
    });

    expect(element.dataset.animationState).not.toBe("active");
  });

  it("ignores non-intersecting entries", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    act(() => {
      latestObserver().emit(element, 1, false);
    });

    expect(element.dataset.animationState).not.toBe("active");
  });

  it("ignores entries for unrelated elements", () => {
    const view = render(<Harness />);

    act(() => {
      latestObserver().emit(view.getByTestId("child"));
    });

    expect(view.getByTestId("reveal").dataset.animationState).not.toBe("active");
  });

  it("activates at the configured threshold", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    act(() => {
      latestObserver().emit(element, 0.15);
    });

    expect(element.dataset.animationState).toBe("active");
  });

  it("disconnects observers after activation", () => {
    const view = render(<Harness />);

    const intersection = latestObserver();

    const resize = latestResizeObserver();

    activate(view.getByTestId("reveal"));

    expect(intersection.disconnect).toHaveBeenCalled();

    expect(resize.disconnect).toHaveBeenCalled();
  });

  it("completes after a matching animation event", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    activate(element);

    emitAnimationEvent(element, "animationend");

    expect(element.dataset.animationState).toBe("complete");
  });

  it("completes after animation cancellation", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    activate(element);

    emitAnimationEvent(element, "animationcancel");

    expect(element.dataset.animationState).toBe("complete");
  });

  it("ignores unrelated animation names", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    activate(element);

    emitAnimationEvent(element, "animationend", "unrelated-animation");

    expect(element.dataset.animationState).toBe("active");
  });

  it("ignores animation events from descendants", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    activate(element);

    emitAnimationEvent(view.getByTestId("child"), "animationend");

    expect(element.dataset.animationState).toBe("active");
  });

  it("uses the duration, delay and completion buffer", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    activate(element);

    act(() => {
      vi.advanceTimersByTime(949);
    });

    expect(element.dataset.animationState).toBe("active");

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(element.dataset.animationState).toBe("complete");
  });

  it("supports millisecond CSS time values", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    element.style.animationDuration = "400ms";

    element.style.animationDelay = "100ms";

    activate(element);

    act(() => {
      vi.advanceTimersByTime(649);
    });

    expect(element.dataset.animationState).toBe("active");

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(element.dataset.animationState).toBe("complete");
  });

  it("completes immediately without a reveal animation", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    element.style.animationName = "none";

    activate(element);

    expect(element.dataset.animationState).toBe("complete");
  });

  it("reveals content when a descendant receives focus", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    act(() => {
      view.getByRole("button").focus();
    });

    expect(element.dataset.animationState).toBe("complete");
  });

  it("interrupts active animation when focus enters", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    activate(element);

    act(() => {
      view.getByRole("button").focus();
    });

    expect(element.dataset.animationState).toBe("complete");
  });

  it("does not replay a completed animation", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    const observer = latestObserver();

    activate(element);

    emitAnimationEvent(element, "animationend");

    act(() => {
      observer.emit(element);
    });

    expect(element.dataset.animationState).toBe("complete");
  });

  it("completes when the document motion policy changes", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    document.documentElement.dataset.motion = "reduced";

    activate(element);

    expect(element.dataset.animationState).toBe("complete");
  });
});

describe("Adaptive viewport geometry", () => {
  it("preserves the threshold for normal elements", () => {
    render(<Harness />);

    expect(latestObserver().options?.threshold).toBeCloseTo(0.15);
  });

  it("reduces the threshold for oversized elements", () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(
      createBounds(500, 10000),
    );

    render(<Harness />);

    expect(latestObserver().options?.threshold).toBeCloseTo(0.064);
  });

  it("accounts for oversized width and height", () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(
      createBounds(2000, 8000),
    );

    render(<Harness />);

    expect(latestObserver().options?.threshold).toBeCloseTo(0.04);
  });

  it("recalculates the threshold after viewport resize", () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(createBounds(500, 8000));

    render(<Harness />);

    const previous = latestObserver();

    vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(400);

    act(() => {
      window.dispatchEvent(new Event("resize"));
    });

    expect(previous.disconnect).toHaveBeenCalled();

    expect(latestObserver().options?.threshold).toBeCloseTo(0.04);
  });

  it("recalculates the threshold after element resize", () => {
    render(<Harness />);

    const previous = latestObserver();

    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(createBounds(500, 8000));

    act(() => {
      latestResizeObserver().emit();
    });

    expect(previous.disconnect).toHaveBeenCalled();

    expect(latestObserver().options?.threshold).toBeCloseTo(0.08);
  });

  it("does not recreate observers for unchanged geometry", () => {
    render(<Harness />);

    act(() => {
      window.dispatchEvent(new Event("resize"));
    });

    expect(IntersectionObserverMock.instances).toHaveLength(1);
  });

  it("ignores callbacks from replaced observers", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    const previous = latestObserver();

    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(createBounds(500, 8000));

    act(() => {
      latestResizeObserver().emit();

      previous.emit(element);
    });

    expect(element.dataset.animationState).not.toBe("active");

    activate(element);

    expect(element.dataset.animationState).toBe("active");
  });

  it("handles zero-sized elements", () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(createBounds(0, 0));

    render(<Harness />);

    expect(latestObserver().options?.threshold).toBeCloseTo(0.15);
  });

  it.each([
    [-1, 0],
    [0, 0],
    [0.5, 0.5],
    [2, 0.8],
    [Number.NaN, 0.15],
    [Number.POSITIVE_INFINITY, 0.15],
  ])("normalizes threshold %s to %s", (threshold, expected) => {
    render(<Harness threshold={threshold} />);

    expect(latestObserver().options?.threshold).toBeCloseTo(expected);
  });
});

describe("Motion accessibility and fallbacks", () => {
  it("completes immediately under reduced motion", () => {
    policy.reduced = true;

    const view = render(<Harness />);

    expect(view.getByTestId("reveal").dataset.animationState).toBe("complete");

    expect(IntersectionObserverMock.instances).toHaveLength(0);
  });

  it("completes immediately when animations are disabled", () => {
    policy.enabled = false;

    const view = render(<Harness />);

    expect(view.getByTestId("reveal").dataset.animationState).toBe("complete");
  });

  it("completes active animation when reduced motion is enabled", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    activate(element);

    policy.reduced = true;

    view.rerender(<Harness />);

    expect(element.dataset.animationState).toBe("complete");
  });

  it("completes active animation when motion is disabled", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    activate(element);

    policy.enabled = false;

    view.rerender(<Harness />);

    expect(element.dataset.animationState).toBe("complete");
  });

  it("does not replay when full motion is restored", () => {
    policy.reduced = true;

    const view = render(<Harness />);

    policy.reduced = false;

    view.rerender(<Harness />);

    expect(view.getByTestId("reveal").dataset.animationState).toBe("complete");

    expect(IntersectionObserverMock.instances).toHaveLength(0);
  });

  it("completes safely without IntersectionObserver", () => {
    vi.stubGlobal("IntersectionObserver", undefined);

    const view = render(<Harness />);

    expect(view.getByTestId("reveal").dataset.animationState).toBe("complete");
  });

  it("continues without ResizeObserver", () => {
    vi.stubGlobal("ResizeObserver", undefined);

    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    activate(element);

    expect(element.dataset.animationState).toBe("active");

    emitAnimationEvent(element, "animationend");

    expect(element.dataset.animationState).toBe("complete");
  });
});

describe("Viewport lifecycle resource cleanup", () => {
  it("disconnects observers on unmount", () => {
    const view = render(<Harness />);

    const intersection = latestObserver();

    const resize = latestResizeObserver();

    view.unmount();

    expect(intersection.disconnect).toHaveBeenCalled();

    expect(resize.disconnect).toHaveBeenCalled();
  });

  it("ignores observer callbacks after unmount", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    const observer = latestObserver();

    view.unmount();

    act(() => {
      observer.emit(element);
    });

    expect(element.dataset.animationState).not.toBe("active");
  });

  it("clears the completion timer after animation ends", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    const clearTimeout = vi.spyOn(window, "clearTimeout");

    activate(element);

    emitAnimationEvent(element, "animationend");

    expect(clearTimeout).toHaveBeenCalled();
  });

  it("clears active completion timers on unmount", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    const clearTimeout = vi.spyOn(window, "clearTimeout");

    activate(element);

    view.unmount();

    expect(clearTimeout).toHaveBeenCalled();

    expect(element.dataset.animationState).toBe("complete");
  });

  it("removes resize listeners during cleanup", () => {
    const removeListener = vi.spyOn(window, "removeEventListener");

    const view = render(<Harness />);

    view.unmount();

    expect(removeListener).toHaveBeenCalledWith("resize", expect.any(Function));
  });

  it("removes element event listeners during cleanup", () => {
    const view = render(<Harness />);

    const element = view.getByTestId("reveal");

    const removeListener = vi.spyOn(element, "removeEventListener");

    view.unmount();

    for (const event of ["animationend", "animationcancel", "focusin"]) {
      expect(removeListener).toHaveBeenCalledWith(event, expect.any(Function));
    }
  });
});
