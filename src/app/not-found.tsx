import Link from "next/link";

import { ArrowLeft, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <section
      className="centered-page"
      aria-labelledby="not-found-title"
    >
      <div className="status-panel">
        <Compass
          className="status-icon"
          aria-hidden="true"
          strokeWidth={1.5}
        />

        <div className="status-label">
          Error 404
        </div>

        <h1 id="not-found-title">
          Page not found
        </h1>

        <p>
          The page you are looking for does not exist or
          may have been moved.
        </p>

        <div className="status-actions">
          <Link className="button-primary" href="/">
            <ArrowLeft size={18} aria-hidden="true" />
            Back to Home
          </Link>
        </div>
      </div>
    </section>
  );
}
