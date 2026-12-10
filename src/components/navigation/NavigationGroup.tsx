"use client";

import NavigationItem from "@/components/navigation/NavigationItem";

import { isNavigationItemActive } from "@/lib/utils/navigation";

import type { NavigationGroup as NavigationGroupData } from "@/types/navigation";

interface NavigationGroupProps {
  readonly group: NavigationGroupData;

  readonly pathname: string;

  readonly collapsed?: boolean;

  readonly onNavigate?: () => void;
}

export default function NavigationGroup({
  group,

  pathname,

  collapsed = false,

  onNavigate,
}: NavigationGroupProps) {
  return (
    <div
      className="navigation-group"
      data-collapsed={collapsed}
      data-group={group.id}
      role="group"
      aria-label={group.label}
    >
      {!collapsed && <p className="navigation-group-label">{group.label}</p>}

      <ul className="navigation-group-list">
        {group.items.map((item) => (
          <NavigationItem
            key={item.id}
            item={item}
            pathname={pathname}
            active={isNavigationItemActive(pathname, item)}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
    </div>
  );
}
