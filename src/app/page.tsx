import {
  Code2,
  Terminal,
  Layers3,
  Eye,
  Accessibility,
  Gauge,
  Workflow,
  ShieldCheck,
} from "lucide-react";

import { FaGithub } from "react-icons/fa6";

import AnimatedSection from "@/components/animations/AnimatedSection";

import AnimationPreferenceControl from "@/components/animations/AnimationPreferenceControl";

import FadeIn from "@/components/animations/FadeIn";

import Reveal from "@/components/animations/Reveal";

import StaggerContainer from "@/components/animations/StaggerContainer";

import StaggerItem from "@/components/animations/StaggerItem";

import SectionHeading from "@/components/ui/SectionHeading";

import { SITE_CONFIG } from "@/config/site.config";

const animationCapabilities = [
  {
    id: "viewport-reveal",

    title: "Viewport Reveal",

    description: "Section entrances activate when relevant content enters the visible viewport.",

    icon: Eye,
  },
  {
    id: "stagger-sequence",

    title: "Stagger Sequences",

    description: "Related interface elements use coordinated entrance delays.",

    icon: Layers3,
  },
  {
    id: "accessible-motion",

    title: "Accessible Motion",

    description: "Optional movement respects system and individual motion preferences.",

    icon: Accessibility,
  },
  {
    id: "performance",

    title: "Performance Awareness",

    description: "Reusable animation primitives avoid unnecessary continuous rendering.",

    icon: Gauge,
  },
  {
    id: "reusable-components",

    title: "Reusable Components",

    description:
      "Shared section wrappers provide consistent animation behaviour throughout the portfolio.",

    icon: Workflow,
  },
  {
    id: "progressive-enhancement",

    title: "Progressive Enhancement",

    description: "Essential content remains available even when optional animation is unavailable.",

    icon: ShieldCheck,
  },
] as const;

export default function HomePage() {
  return (
    <>
      <section className="centered-page" aria-labelledby="homepage-title">
        <div className="status-panel">
          <FadeIn decorative>
            <Code2 className="status-icon" aria-hidden="true" strokeWidth={1.5} />
          </FadeIn>

          <div className="status-label">
            <Terminal size={16} aria-hidden="true" />

            {SITE_CONFIG.identity.brandName}
          </div>

          <h1 id="homepage-title">{SITE_CONFIG.identity.name}</h1>

          <h2>{SITE_CONFIG.identity.professionalTitle}</h2>

          <p>
            Building intelligent, scalable and reliable digital solutions through software
            engineering, research and technology innovation.
          </p>

          <p>Professional portfolio development is currently in progress.</p>

          <div className="status-actions">
            <a
              className="button-primary"
              href={SITE_CONFIG.social.github.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <FaGithub size={20} aria-hidden="true" />
              GitHub Profile
            </a>
          </div>

          <div className="divider" />

          <AnimationPreferenceControl />

          <div className="divider" />

          <small className="status-label">
            Portfolio Foundation &mdash; Version {SITE_CONFIG.application.version}
          </small>
        </div>
      </section>

      <AnimatedSection
        id="animation-preview"
        labelledBy="animation-preview-title"
        className="animation-preview-section"
        animate={false}
      >
        <Reveal preset="fade-up" distance={12}>
          <SectionHeading
            id="animation-preview-title"
            eyebrow="Development Preview"
            title="Global Animation Framework"
            description="A reusable foundation for coordinated, accessible and performance-aware portfolio animations."
          />
        </Reveal>

        <StaggerContainer
          className="animation-preview-grid"
          staggerChildren={0.08}
          delayChildren={0}
        >
          {animationCapabilities.map((capability) => {
            const Icon = capability.icon;

            return (
              <StaggerItem key={capability.id} preset="fade-up" distance={12}>
                <article
                  className="animation-preview-card"
                  data-animation-preview-card={capability.id}
                >
                  <div className="animation-preview-card-icon" aria-hidden="true">
                    <Icon size={24} strokeWidth={1.7} />
                  </div>

                  <h3>{capability.title}</h3>

                  <p>{capability.description}</p>
                </article>
              </StaggerItem>
            );
          })}
        </StaggerContainer>

        <FadeIn>
          <p className="animation-preview-note">
            Temporary development preview. These animation components will be reused throughout the
            final professional portfolio.
          </p>
        </FadeIn>
      </AnimatedSection>
    </>
  );
}
