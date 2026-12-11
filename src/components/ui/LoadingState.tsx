import { LoaderCircle } from "lucide-react";

export interface LoadingStateProps {
  readonly title?: string;

  readonly description?: string;

  readonly fullPage?: boolean;

  readonly className?: string;
}

/**
 * Reusable loading indicator for asynchronous portfolio content.
 *
 * This component must not wrap essential server-rendered
 * portfolio content in a global loading boundary.
 */
export default function LoadingState({
  title = "Loading portfolio",
  description = "Please wait while the content is prepared.",
  fullPage = false,
  className,
}: LoadingStateProps) {
  const classes = [fullPage ? "centered-page" : "full-width", className].filter(Boolean).join(" ");

  return (
    <div className={classes} role="status" aria-live="polite" aria-atomic="true">
      <div className="status-panel">
        <LoaderCircle className="status-icon animate-spin" aria-hidden="true" />

        <p className="font-display">{title}</p>

        <p>{description}</p>
      </div>
    </div>
  );
}
