"use client";

import Link from "next/link";

import NavigationIcon from "@/components/navigation/NavigationIcons";

import { isNavigationItemAvailable, normalizePathname } from "@/lib/utils/navigation";

import type { NavigationItem as NavigationItemData } from "@/types/navigation";

interface NavigationItemProps {
  readonly item: NavigationItemData;
  readonly pathname: string;
  readonly active?: boolean;
  readonly collapsed?: boolean;
  readonly onNavigate?: () => void;
}

export default function NavigationItem({
  item,
  pathname,
  active = false,
  collapsed = false,
  onNavigate,
}: NavigationItemProps) {
  const available = isNavigationItemAvailable(item);

  const exactMatch = normalizePathname(pathname) === normalizePathname(item.href);

  const unavailableLabel = `${item.label} — Coming soon`;

  const itemContent = (
    <>
      <span className="navigation-item-icon" aria-hidden="true">
        <NavigationIcon name={item.icon} size={20} />
      </span>

      {!collapsed && <span className="navigation-item-label">{item.label}</span>}

      {!available && !collapsed && <span className="navigation-item-planned">Soon</span>}

      {active && available && <span className="navigation-item-indicator" aria-hidden="true" />}
    </>
  );

  if (!available) {
    return (
      <li className="navigation-list-item">
        <span
          role="link"
          className="navigation-item navigation-item-unavailable"
          data-collapsed={collapsed}
          data-active={false}
          aria-disabled="true"
          aria-label={collapsed ? unavailableLabel : undefined}
          title={collapsed ? unavailableLabel : undefined}
        >
          {itemContent}
        </span>
      </li>
    );
  }

  return (
    <li className="navigation-list-item">
      <Link
        href={item.href}
        prefetch={normalizePathname(item.href) === "/" ? false : undefined}
        className="navigation-item"
        data-active={active}
        data-collapsed={collapsed}
        aria-current={exactMatch ? "page" : active ? "location" : undefined}
        aria-label={collapsed ? item.label : undefined}
        title={item.label}
        onClick={onNavigate}
      >
        {itemContent}
      </Link>
    </li>
  );
}
