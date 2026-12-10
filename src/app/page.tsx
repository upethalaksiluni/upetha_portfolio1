import {
  Code2,
  Terminal,
} from "lucide-react";

import { FaGithub } from "react-icons/fa6";

import ThemeSwitcher from "@/components/ui/ThemeSwitcher";

export default function HomePage() {
  return (
    <section
      className="centered-page"
      aria-labelledby="homepage-title"
    >
      <div className="status-panel animate-fade-in-up">
        <Code2
          className="status-icon"
          aria-hidden="true"
          strokeWidth={1.5}
        />

        <div className="status-label">
          <Terminal
            size={16}
            aria-hidden="true"
          />

          Engineering Intelligence
        </div>

        <h1 id="homepage-title">
          Upetha Laksiluni
        </h1>

        <h2>Software Engineer</h2>

        <p>
          Building intelligent, scalable and reliable
          digital solutions through software engineering,
          research and technology innovation.
        </p>

        <p>
          Professional portfolio development is currently
          in progress.
        </p>

        <div className="status-actions">
          <a
            className="button-primary"
            href="https://github.com/upethalaksiluni"
            target="_blank"
            rel="noopener noreferrer"
          >
            <FaGithub
              size={20}
              aria-hidden="true"
            />

            GitHub Profile
          </a>
        </div>

        <div className="divider" />

        <div className="stack-sm">
          <span className="technical-label">
            Theme System
          </span>

          <ThemeSwitcher />
        </div>

        <small className="status-label">
          Portfolio Foundation &mdash; Version 0.1.0
        </small>
      </div>
    </section>
  );
}
