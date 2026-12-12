import Link from "next/link";

import { SITE_CONFIG } from "@/config/site.config";

interface NavigationBrandProps {
  readonly collapsed?: boolean;

  readonly onNavigate?: () => void;
}

export default function NavigationBrand({
  collapsed = false,

  onNavigate,
}: NavigationBrandProps) {
  const { name, initials, professionalTitle } = SITE_CONFIG.identity;

  /**
   * Only provide an explicit accessible name when
   * the sidebar is collapsed and the full brand
   * text is not visually displayed.
   *
   * In expanded and mobile layouts, allow the
   * browser to derive the accessible name from
   * the actual visible content.
   */
  const accessibleName = collapsed ? `${initials} - ${name} - Home` : undefined;

  return (
    <Link
      href="/"
      prefetch={false}
      className="navigation-brand"
      data-collapsed={collapsed}
      aria-label={accessibleName}
      title={name}
      onClick={onNavigate}
    >
      <span className="navigation-brand-mark" aria-hidden="true">
        <span className="navigation-brand-mark-corner navigation-brand-mark-corner-top" />

        <span className="navigation-brand-initials">{initials}</span>

        <span className="navigation-brand-mark-corner navigation-brand-mark-corner-bottom" />
      </span>

      {!collapsed && (
        <span className="navigation-brand-copy">
          <span className="navigation-brand-name">{name}</span>

          <span className="navigation-brand-role">{professionalTitle}</span>
        </span>
      )}
    </Link>
  );
}
