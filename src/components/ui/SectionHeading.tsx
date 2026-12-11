import type { ReactNode } from "react";

export interface SectionHeadingProps {
  readonly id: string;

  readonly title: string;

  readonly eyebrow?: string;

  readonly description?: string;

  readonly align?: "left" | "center";

  readonly level?: 2 | 3;

  readonly className?: string;

  readonly actions?: ReactNode;
}

export default function SectionHeading({
  id,
  title,
  eyebrow,
  description,
  align = "left",
  level = 2,
  className,
  actions,
}: SectionHeadingProps) {
  const Heading = level === 3 ? "h3" : "h2";

  const classes = ["portfolio-section-heading", `portfolio-section-heading--${align}`, className]
    .filter(Boolean)
    .join(" ");

  return (
    <header className={classes}>
      <div className="portfolio-section-heading-content">
        {eyebrow && (
          <span className="portfolio-section-eyebrow">
            <span className="portfolio-section-eyebrow-line" aria-hidden="true" />

            {eyebrow}
          </span>
        )}

        <Heading id={id} className="portfolio-section-title">
          {title}
        </Heading>

        {description && <p className="portfolio-section-description">{description}</p>}
      </div>

      {actions && <div className="portfolio-section-heading-actions">{actions}</div>}
    </header>
  );
}
