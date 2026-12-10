import { Code2, Terminal } from "lucide-react";

import { FaGithub } from "react-icons/fa6";

import { SITE_CONFIG } from "@/config/site.config";

export default function HomePage() {
  return (
    <section className="centered-page" aria-labelledby="homepage-title">
      <div className="status-panel animate-fade-in-up">
        <Code2 className="status-icon" aria-hidden="true" strokeWidth={1.5} />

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

        <small className="status-label">
          Portfolio Foundation &mdash; Version {SITE_CONFIG.application.version}
        </small>
      </div>
    </section>
  );
}
