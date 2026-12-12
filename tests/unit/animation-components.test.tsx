/* @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { HTMLAttributes, ReactNode } from "react";

import AnimatedCard from "@/components/animations/AnimatedCard";
import AnimatedSection from "@/components/animations/AnimatedSection";
import AnimationPreferenceControl from "@/components/animations/AnimationPreferenceControl";
import FadeIn from "@/components/animations/FadeIn";
import Reveal from "@/components/animations/Reveal";
import StaggerContainer from "@/components/animations/StaggerContainer";
import StaggerItem from "@/components/animations/StaggerItem";

import type { AnimationPreference, AnimationPreset } from "@/types/animation";

const policy = vi.hoisted(() => ({
  hydrated: true,
  enabled: true,
  reduced: false,
  preference: "system" as AnimationPreference,
  setPreference: vi.fn(),
}));

const motionCapture = vi.hoisted(() => ({
  props: vi.fn(),
}));

vi.mock("@/hooks/useHydrated", () => ({
  useHydrated: () => policy.hydrated,
}));

vi.mock("@/hooks/useAnimation", () => ({
  useAnimation: () => ({
    preference: policy.preference,
    animationsEnabled: policy.enabled,
    shouldReduceMotion: policy.reduced,
    setPreference: policy.setPreference,
  }),
}));

vi.mock("@/hooks/useViewportAnimation", () => ({
  useViewportAnimation: () => ({
    elementRef: { current: null },
    canAnimate: policy.hydrated && policy.enabled && !policy.reduced,
  }),
}));

interface MockMotionProps extends HTMLAttributes<HTMLDivElement> {
  readonly children?: ReactNode;
  readonly initial?: unknown;
  readonly animate?: unknown;
  readonly whileHover?: unknown;
  readonly transition?: unknown;
}

vi.mock("motion/react", () => ({
  motion: {
    div: ({ children, initial, animate, whileHover, transition, ...domProps }: MockMotionProps) => {
      motionCapture.props({
        initial,
        animate,
        whileHover,
        transition,
      });

      return <div {...domProps}>{children}</div>;
    },
  },
}));

function getReveal(container: HTMLElement): HTMLElement {
  const element = container.querySelector<HTMLElement>('[data-animation-component="reveal"]');

  if (!element) {
    throw new Error("Reveal component was not rendered.");
  }

  return element;
}

function getReveals(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-animation-component="reveal"]'));
}

function getStaggerItems(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>('[data-animation-component="stagger-item"]'),
  );
}

function getStaggerDelays(container: HTMLElement): number[] {
  return getStaggerItems(container).map((element) => Number(element.dataset.staggerDelay));
}

function getCssProperty(element: HTMLElement, property: string): string {
  return element.style.getPropertyValue(property).trim();
}

function expectDelays(actual: number[], expected: number[]): void {
  expect(actual).toHaveLength(expected.length);

  expected.forEach((delay, index) => {
    expect(actual[index]).toBeCloseTo(delay);
  });
}

function getCard(container: HTMLElement): HTMLElement {
  const card = container.querySelector<HTMLElement>('[data-animation-component="card"]');

  if (!card) {
    throw new Error("AnimatedCard was not rendered.");
  }

  return card;
}

function renderStagger(count: number, staggerChildren?: number, delayChildren?: number) {
  return render(
    <StaggerContainer staggerChildren={staggerChildren} delayChildren={delayChildren}>
      {Array.from({ length: count }, (_, index) => (
        <StaggerItem key={index}>Item {index + 1}</StaggerItem>
      ))}
    </StaggerContainer>,
  );
}

beforeEach(() => {
  policy.hydrated = true;
  policy.enabled = true;
  policy.reduced = false;
  policy.preference = "system";

  policy.setPreference.mockClear();
  motionCapture.props.mockClear();
});

afterEach(() => {
  cleanup();

  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Reveal component", () => {
  it("renders its children", () => {
    render(<Reveal>Reveal content</Reveal>);

    expect(screen.getByText("Reveal content")).toBeTruthy();
  });

  it("preserves its base and custom classes", () => {
    const view = render(<Reveal className="custom-reveal">Content</Reveal>);

    const element = getReveal(view.container);

    expect(element.classList.contains("viewport-reveal")).toBe(true);

    expect(element.classList.contains("custom-reveal")).toBe(true);
  });

  it("uses the default reveal configuration", () => {
    const view = render(<Reveal>Content</Reveal>);

    const element = getReveal(view.container);

    expect(element.dataset.animationPreset).toBe("fade-up");

    expect(getCssProperty(element, "--reveal-duration")).toBe("0.6s");

    expect(getCssProperty(element, "--reveal-delay")).toBe("0s");

    expect(getCssProperty(element, "--reveal-distance")).toBe("20px");

    expect(getCssProperty(element, "--reveal-scale")).toBe("0.96");
  });

  it.each<AnimationPreset>(["fade", "fade-up", "fade-down", "fade-left", "fade-right", "scale"])(
    "supports the %s preset",
    (preset) => {
      const view = render(<Reveal preset={preset}>Content</Reveal>);

      expect(getReveal(view.container).dataset.animationPreset).toBe(preset);
    },
  );

  it.each([
    ["fast", "0.15s"],
    ["normal", "0.25s"],
    ["slow", "0.4s"],
    ["enter", "0.6s"],
  ] as const)("supports the %s duration", (duration, expected) => {
    const view = render(<Reveal duration={duration}>Content</Reveal>);

    expect(getCssProperty(getReveal(view.container), "--reveal-duration")).toBe(expected);
  });

  it.each([
    [-1, "0s"],
    [0, "0s"],
    [0.5, "0.5s"],
    [10, "2s"],
    [Number.NaN, "0s"],
    [Number.POSITIVE_INFINITY, "0s"],
  ])("normalizes delay %s to %s", (delay, expected) => {
    const view = render(<Reveal delay={delay}>Content</Reveal>);

    expect(getCssProperty(getReveal(view.container), "--reveal-delay")).toBe(expected);
  });

  it.each([
    [-10, "0px"],
    [0, "0px"],
    [32, "32px"],
    [1000, "64px"],
    [Number.NaN, "20px"],
    [Number.POSITIVE_INFINITY, "20px"],
  ])("normalizes distance %s to %s", (distance, expected) => {
    const view = render(<Reveal distance={distance}>Content</Reveal>);

    expect(getCssProperty(getReveal(view.container), "--reveal-distance")).toBe(expected);
  });

  it("preserves accessibility for meaningful content", () => {
    const view = render(<Reveal>Meaningful content</Reveal>);

    const element = getReveal(view.container);

    expect(element.hasAttribute("aria-hidden")).toBe(false);

    expect(getCssProperty(element, "--reveal-opacity")).toBe("0.85");
  });

  it("marks decorative content as hidden from assistive technology", () => {
    const view = render(<Reveal decorative>Decorative content</Reveal>);

    const element = getReveal(view.container);

    expect(element.getAttribute("aria-hidden")).toBe("true");

    expect(getCssProperty(element, "--reveal-opacity")).toBe("0");
  });

  it("reports animation eligibility under full motion", () => {
    const view = render(<Reveal>Content</Reveal>);

    expect(getReveal(view.container).dataset.animationEnabled).toBe("true");
  });

  it("reports ineligibility before hydration", () => {
    policy.hydrated = false;

    const view = render(<Reveal>Content</Reveal>);

    expect(getReveal(view.container).dataset.animationEnabled).toBe("false");
  });

  it("reports ineligibility under reduced motion", () => {
    policy.reduced = true;

    const view = render(<Reveal>Content</Reveal>);

    expect(getReveal(view.container).dataset.animationEnabled).toBe("false");
  });

  it("reports ineligibility when animations are disabled", () => {
    policy.enabled = false;

    const view = render(<Reveal>Content</Reveal>);

    expect(getReveal(view.container).dataset.animationEnabled).toBe("false");
  });
});

describe("FadeIn component", () => {
  it("uses the fade preset", () => {
    const view = render(<FadeIn>Fade content</FadeIn>);

    expect(getReveal(view.container).dataset.animationPreset).toBe("fade");

    expect(screen.getByText("Fade content")).toBeTruthy();
  });

  it("forwards duration, delay and custom class", () => {
    const view = render(
      <FadeIn className="custom-fade" duration="fast" delay={0.3}>
        Content
      </FadeIn>,
    );

    const element = getReveal(view.container);

    expect(element.classList.contains("custom-fade")).toBe(true);

    expect(getCssProperty(element, "--reveal-duration")).toBe("0.15s");

    expect(getCssProperty(element, "--reveal-delay")).toBe("0.3s");
  });

  it("forwards decorative accessibility behavior", () => {
    const view = render(<FadeIn decorative>Decoration</FadeIn>);

    expect(getReveal(view.container).getAttribute("aria-hidden")).toBe("true");
  });
});

describe("AnimatedSection component", () => {
  it("renders an accessible named section", () => {
    render(
      <AnimatedSection id="engineering" labelledBy="engineering-heading">
        <h2 id="engineering-heading">Engineering</h2>
      </AnimatedSection>,
    );

    const section = screen.getByRole("region", { name: "Engineering" });

    expect(section.tagName).toBe("SECTION");

    expect(section.id).toBe("engineering");

    expect(section.dataset.portfolioSection).toBe("engineering");

    expect(section.getAttribute("aria-labelledby")).toBe("engineering-heading");
  });

  it("renders its animated content by default", () => {
    const view = render(
      <AnimatedSection id="example" labelledBy="example-heading">
        <h2 id="example-heading">Example</h2>
      </AnimatedSection>,
    );

    expect(getReveal(view.container).dataset.animationPreset).toBe("fade-up");
  });

  it("preserves section and content classes", () => {
    const view = render(
      <AnimatedSection
        id="example"
        labelledBy="example-heading"
        className="custom-section"
        contentClassName="custom-content"
      >
        <h2 id="example-heading">Example</h2>
      </AnimatedSection>,
    );

    const section = screen.getByRole("region", { name: "Example" });

    expect(section.classList.contains("portfolio-section")).toBe(true);

    expect(section.classList.contains("custom-section")).toBe(true);

    const content = getReveal(view.container);

    expect(content.classList.contains("portfolio-section-content")).toBe(true);

    expect(content.classList.contains("custom-content")).toBe(true);
  });

  it("forwards animation preset and duration", () => {
    const view = render(
      <AnimatedSection id="example" labelledBy="example-heading" preset="scale" duration="slow">
        <h2 id="example-heading">Example</h2>
      </AnimatedSection>,
    );

    const content = getReveal(view.container);

    expect(content.dataset.animationPreset).toBe("scale");

    expect(getCssProperty(content, "--reveal-duration")).toBe("0.4s");
  });

  it("renders static content when animation is disabled", () => {
    const view = render(
      <AnimatedSection
        id="example"
        labelledBy="example-heading"
        animate={false}
        contentClassName="static-content"
      >
        <h2 id="example-heading">Example</h2>
      </AnimatedSection>,
    );

    expect(getReveals(view.container)).toHaveLength(0);

    expect(
      view.container.querySelector(".portfolio-section-content.static-content"),
    ).not.toBeNull();

    expect(screen.getByRole("region", { name: "Example" })).toBeTruthy();
  });
});

describe("StaggerContainer component", () => {
  it("renders all stagger items", () => {
    const view = renderStagger(6);

    expect(getStaggerItems(view.container)).toHaveLength(6);

    expect(getReveals(view.container)).toHaveLength(6);
  });

  it("uses the default stagger interval", () => {
    const view = renderStagger(6);

    expectDelays(getStaggerDelays(view.container), [0, 0.08, 0.16, 0.24, 0.32, 0.4]);
  });

  it("supports a custom interval and initial delay", () => {
    const view = renderStagger(4, 0.1, 0.2);

    expectDelays(getStaggerDelays(view.container), [0.2, 0.3, 0.4, 0.5]);
  });

  it("clamps negative stagger intervals", () => {
    const view = renderStagger(3, -1, 0.2);

    expectDelays(getStaggerDelays(view.container), [0.2, 0.2, 0.2]);
  });

  it("clamps excessive stagger intervals", () => {
    const view = renderStagger(3, 10, 0);

    expectDelays(getStaggerDelays(view.container), [0, 0.3, 0.6]);
  });

  it("clamps negative initial delays", () => {
    const view = renderStagger(3, 0.1, -10);

    expectDelays(getStaggerDelays(view.container), [0, 0.1, 0.2]);
  });

  it("clamps excessive initial delays", () => {
    const view = renderStagger(3, 0.1, 10);

    expectDelays(getStaggerDelays(view.container), [2, 2, 2]);
  });

  it("uses safe defaults for non-finite values", () => {
    const view = renderStagger(3, Number.NaN, Number.POSITIVE_INFINITY);

    expectDelays(getStaggerDelays(view.container), [0, 0.08, 0.16]);
  });

  it("caps every accumulated delay at two seconds", () => {
    const view = renderStagger(5, 0.3, 1.7);

    expectDelays(getStaggerDelays(view.container), [1.7, 2, 2, 2, 2]);
  });

  it("propagates context delays into reveal CSS properties", () => {
    const view = renderStagger(4, 0.1, 0.2);

    const delays = getReveals(view.container).map((element) =>
      Number.parseFloat(getCssProperty(element, "--reveal-delay")),
    );

    expectDelays(delays, [0.2, 0.3, 0.4, 0.5]);
  });

  it("preserves the container class", () => {
    const view = render(
      <StaggerContainer className="custom-stagger">
        <StaggerItem>Content</StaggerItem>
      </StaggerContainer>,
    );

    const container = view.container.querySelector(
      '[data-animation-component="stagger-container"]',
    );

    expect(container?.classList.contains("custom-stagger")).toBe(true);
  });

  it("supports an empty container", () => {
    const view = render(<StaggerContainer>{null}</StaggerContainer>);

    expect(getStaggerItems(view.container)).toHaveLength(0);
  });
});

describe("StaggerItem component", () => {
  it("uses zero delay outside a stagger container", () => {
    const view = render(<StaggerItem>Standalone item</StaggerItem>);

    expectDelays(getStaggerDelays(view.container), [0]);

    expect(getCssProperty(getReveal(view.container), "--reveal-delay")).toBe("0s");
  });

  it("forwards preset, duration and distance", () => {
    const view = render(
      <StaggerItem preset="fade-left" duration="fast" distance={32}>
        Content
      </StaggerItem>,
    );

    const reveal = getReveal(view.container);

    expect(reveal.dataset.animationPreset).toBe("fade-left");

    expect(getCssProperty(reveal, "--reveal-duration")).toBe("0.15s");

    expect(getCssProperty(reveal, "--reveal-distance")).toBe("32px");
  });

  it("preserves the item class and children", () => {
    const view = render(<StaggerItem className="custom-item">Item content</StaggerItem>);

    expect(getStaggerItems(view.container)[0]?.classList.contains("custom-item")).toBe(true);

    expect(screen.getByText("Item content")).toBeTruthy();
  });

  it("reports reduced-motion ineligibility", () => {
    policy.reduced = true;

    const view = render(<StaggerItem>Content</StaggerItem>);

    expect(getReveal(view.container).dataset.animationEnabled).toBe("false");
  });

  it("reports disabled-motion ineligibility", () => {
    policy.enabled = false;

    const view = render(<StaggerItem>Content</StaggerItem>);

    expect(getReveal(view.container).dataset.animationEnabled).toBe("false");
  });
});

describe("AnimatedCard component", () => {
  it("renders children and preserves its class", () => {
    const view = render(<AnimatedCard className="custom-card">Card content</AnimatedCard>);

    expect(getCard(view.container).classList.contains("custom-card")).toBe(true);

    expect(screen.getByText("Card content")).toBeTruthy();
  });

  it("configures the resting animation state", () => {
    render(<AnimatedCard>Content</AnimatedCard>);

    expect(motionCapture.props).toHaveBeenLastCalledWith(
      expect.objectContaining({
        initial: false,
        animate: {
          y: 0,
          scale: 1,
        },
      }),
    );
  });

  it("configures full-motion hover interactions", () => {
    const view = render(<AnimatedCard>Content</AnimatedCard>);

    expect(getCard(view.container).dataset.animationEnabled).toBe("true");

    expect(motionCapture.props).toHaveBeenLastCalledWith(
      expect.objectContaining({
        whileHover: {
          y: -4,
          scale: 1.02,
        },
        transition: {
          duration: 0.25,
          ease: [0.4, 0, 0.2, 1],
        },
      }),
    );
  });

  it("removes hover movement before hydration", () => {
    policy.hydrated = false;

    const view = render(<AnimatedCard>Content</AnimatedCard>);

    expect(getCard(view.container).dataset.animationEnabled).toBe("false");

    expect(motionCapture.props).toHaveBeenLastCalledWith(
      expect.objectContaining({
        whileHover: undefined,
        transition: expect.objectContaining({
          duration: 0,
        }),
      }),
    );
  });

  it("removes hover movement under reduced motion", () => {
    policy.reduced = true;

    const view = render(<AnimatedCard>Content</AnimatedCard>);

    expect(getCard(view.container).dataset.animationEnabled).toBe("false");

    expect(motionCapture.props).toHaveBeenLastCalledWith(
      expect.objectContaining({
        whileHover: undefined,
        transition: expect.objectContaining({
          duration: 0,
        }),
      }),
    );
  });

  it("removes hover movement when animations are disabled", () => {
    policy.enabled = false;

    const view = render(<AnimatedCard>Content</AnimatedCard>);

    expect(getCard(view.container).dataset.animationEnabled).toBe("false");

    expect(motionCapture.props).toHaveBeenLastCalledWith(
      expect.objectContaining({
        whileHover: undefined,
        transition: expect.objectContaining({
          duration: 0,
        }),
      }),
    );
  });

  it("removes hover movement when interactive is false", () => {
    const view = render(<AnimatedCard interactive={false}>Content</AnimatedCard>);

    expect(getCard(view.container).dataset.animationEnabled).toBe("false");

    expect(motionCapture.props).toHaveBeenLastCalledWith(
      expect.objectContaining({
        whileHover: undefined,
        transition: expect.objectContaining({
          duration: 0,
        }),
      }),
    );
  });

  it("updates hover configuration after a preference change", () => {
    const view = render(<AnimatedCard>Content</AnimatedCard>);

    policy.reduced = true;

    view.rerender(<AnimatedCard>Content</AnimatedCard>);

    expect(getCard(view.container).dataset.animationEnabled).toBe("false");

    expect(motionCapture.props).toHaveBeenLastCalledWith(
      expect.objectContaining({
        whileHover: undefined,
      }),
    );

    policy.reduced = false;

    view.rerender(<AnimatedCard>Content</AnimatedCard>);

    expect(getCard(view.container).dataset.animationEnabled).toBe("true");

    expect(motionCapture.props).toHaveBeenLastCalledWith(
      expect.objectContaining({
        whileHover: {
          y: -4,
          scale: 1.02,
        },
      }),
    );
  });
});

describe("AnimationPreferenceControl component", () => {
  it("renders an accessible preference group", () => {
    render(<AnimationPreferenceControl />);

    expect(
      screen.getByRole("group", {
        name: "Animation preferences",
      }),
    ).toBeTruthy();

    expect(screen.getAllByRole("button")).toHaveLength(3);
  });

  it("renders all preference choices", () => {
    render(<AnimationPreferenceControl />);

    for (const name of ["System", "Reduced", "Disabled"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
  });

  it.each([
    ["system", "System"],
    ["reduced", "Reduced"],
    ["disabled", "Disabled"],
  ] as const)("identifies the selected %s preference", (preference, selectedLabel) => {
    policy.preference = preference;

    render(<AnimationPreferenceControl />);

    const buttons = screen.getAllByRole("button");

    const selected = buttons.filter((button) => button.getAttribute("aria-pressed") === "true");

    expect(selected).toHaveLength(1);

    expect(selected[0]).toBe(
      screen.getByRole("button", {
        name: selectedLabel,
      }),
    );
  });

  it.each([
    ["System", "system"],
    ["Reduced", "reduced"],
    ["Disabled", "disabled"],
  ] as const)("selects the %s preference", (label, preference) => {
    render(<AnimationPreferenceControl />);

    fireEvent.click(
      screen.getByRole("button", {
        name: label,
      }),
    );

    expect(policy.setPreference).toHaveBeenCalledTimes(1);

    expect(policy.setPreference).toHaveBeenCalledWith(preference);
  });

  it("disables controls before hydration", () => {
    policy.hydrated = false;

    render(<AnimationPreferenceControl />);

    const group = screen.getByRole("group", {
      name: "Animation preferences",
    }) as HTMLFieldSetElement;

    expect(group.disabled).toBe(true);

    expect(group.getAttribute("aria-busy")).toBe("true");

    expect(screen.getByRole("status").textContent).toContain("Motion preferences initializing");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Disabled",
      }),
    );

    expect(policy.setPreference).not.toHaveBeenCalled();
  });

  it("enables controls after hydration", () => {
    policy.hydrated = false;

    const view = render(<AnimationPreferenceControl />);

    policy.hydrated = true;

    view.rerender(<AnimationPreferenceControl />);

    const group = screen.getByRole("group", {
      name: "Animation preferences",
    }) as HTMLFieldSetElement;

    expect(group.disabled).toBe(false);

    expect(group.getAttribute("aria-busy")).toBe("false");
  });

  it("announces standard motion", () => {
    render(<AnimationPreferenceControl />);

    expect(screen.getByRole("status").textContent).toContain("Standard motion enabled");
  });

  it("announces reduced motion", () => {
    policy.reduced = true;

    render(<AnimationPreferenceControl />);

    expect(screen.getByRole("status").textContent).toContain("Reduced motion enabled");
  });

  it("announces disabled motion with correct precedence", () => {
    policy.enabled = false;
    policy.reduced = true;

    render(<AnimationPreferenceControl />);

    expect(screen.getByRole("status").textContent).toContain("Optional animations disabled");
  });

  it("associates the preference group with its status", () => {
    render(<AnimationPreferenceControl />);

    const group = screen.getByRole("group", { name: "Animation preferences" });

    const status = screen.getByRole("status");

    expect(status.id).not.toBe("");

    expect(group.getAttribute("aria-describedby")).toBe(status.id);
  });

  it("generates independent accessibility IDs", () => {
    render(
      <>
        <AnimationPreferenceControl />
        <AnimationPreferenceControl />
      </>,
    );

    const groups = screen.getAllByRole("group");

    const statuses = screen.getAllByRole("status");

    expect(groups).toHaveLength(2);
    expect(statuses).toHaveLength(2);

    expect(statuses[0]?.id).not.toBe(statuses[1]?.id);

    groups.forEach((group, index) => {
      expect(group.getAttribute("aria-describedby")).toBe(statuses[index]?.id);
    });
  });

  it("preserves custom classes and preference metadata", () => {
    policy.preference = "reduced";
    policy.reduced = true;

    const view = render(<AnimationPreferenceControl className="custom-control" />);

    const control = view.container.querySelector<HTMLElement>(".animation-preference-control");

    expect(control?.classList.contains("custom-control")).toBe(true);

    expect(control?.dataset.hydrated).toBe("true");

    expect(control?.dataset.motionPreference).toBe("reduced");
  });

  it("updates selected state and status after preference changes", () => {
    const view = render(<AnimationPreferenceControl />);

    policy.preference = "disabled";
    policy.enabled = false;
    policy.reduced = true;

    view.rerender(<AnimationPreferenceControl />);

    expect(
      screen
        .getByRole("button", {
          name: "Disabled",
        })
        .getAttribute("aria-pressed"),
    ).toBe("true");

    expect(
      screen
        .getByRole("button", {
          name: "System",
        })
        .getAttribute("aria-pressed"),
    ).toBe("false");

    expect(screen.getByRole("status").textContent).toContain("Optional animations disabled");
  });
});
