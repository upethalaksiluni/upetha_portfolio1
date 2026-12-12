"use client";

import Link from "next/link";

import { ChevronRight } from "lucide-react";

import { ALL_NAVIGATION_ITEMS } from "@/config/navigation.config";

import { useActiveRoute } from "@/hooks/useActiveRoute";

import { isNavigationItemAvailable } from "@/lib/utils/navigation";

interface BreadcrumbsProps {
  readonly className?: string;
}

function isAvailableBreadcrumb(href: string): boolean {
  return ALL_NAVIGATION_ITEMS.some((item) => item.href === href && isNavigationItemAvailable(item));
}

export default function Breadcrumbs({ className }: BreadcrumbsProps) {
  const { breadcrumbs } = useActiveRoute();

  const breadcrumbClassName = ["breadcrumbs", className].filter(Boolean).join(" ");

  return (
    <nav className={breadcrumbClassName} aria-label="Breadcrumb">
      <ol className="breadcrumbs-list">
        {breadcrumbs.map((item, index) => {
          const isLast = index === breadcrumbs.length - 1;

          const canNavigate =
            !isLast && item.href !== undefined && isAvailableBreadcrumb(item.href);

          return (
            <li key={`${index}-${item.label}`} className="breadcrumbs-item">
              {index > 0 && (
                <ChevronRight size={14} className="breadcrumbs-separator" aria-hidden="true" />
              )}

              {canNavigate && item.href ? (
                <Link
                  href={item.href}
                  prefetch={item.href === "/" ? false : undefined}
                  className="breadcrumbs-link"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="breadcrumbs-label" aria-current={isLast ? "page" : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
