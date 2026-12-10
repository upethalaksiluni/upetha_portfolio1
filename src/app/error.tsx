"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

interface ErrorPageProps {
  error: Error & {
    digest?: string;
  };

  reset: () => void;
}

export default function ErrorPage({
  reset,
}: ErrorPageProps) {
  return (
    <section
      className="centered-page"
      aria-labelledby="error-title"
    >
      <div className="status-panel" role="alert">
        <AlertTriangle
          className="status-icon"
          aria-hidden="true"
        />

        <h1 id="error-title">
          Something went wrong
        </h1>

        <p>
          An unexpected error occurred while loading this
          page. Please try again.
        </p>

        <div className="status-actions">
          <button
            className="button-primary"
            type="button"
            onClick={reset}
          >
            <RefreshCw size={18} aria-hidden="true" />
            Try Again
          </button>
        </div>
      </div>
    </section>
  );
}
