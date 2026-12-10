import { LoaderCircle } from "lucide-react";

export default function Loading() {
  return (
    <section
      className="centered-page"
      role="status"
      aria-live="polite"
    >
      <div className="status-panel">
        <LoaderCircle
          className="status-icon animate-spin"
          aria-hidden="true"
        />

        <h2>Loading portfolio</h2>

        <p>Please wait while the content is prepared.</p>
      </div>
    </section>
  );
}
