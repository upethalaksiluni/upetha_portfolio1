"use client";

import { usePathname } from "next/navigation";

import {
  getActiveNavigationItem,
  getBreadcrumbItems,
  getNavigationPageTitle,
  isNavigationItemActive,
  normalizePathname,
} from "@/lib/utils/navigation";

import type { BreadcrumbItem, NavigationItem } from "@/types/navigation";

interface ActiveRouteState {
  readonly pathname: string;

  readonly activeItem: NavigationItem | undefined;

  readonly pageTitle: string;

  readonly breadcrumbs: readonly BreadcrumbItem[];

  readonly isHome: boolean;

  readonly isActive: (item: NavigationItem) => boolean;
}

export function useActiveRoute(): ActiveRouteState {
  const currentPathname = usePathname();

  const pathname = normalizePathname(currentPathname ?? "/");

  const activeItem = getActiveNavigationItem(pathname);

  const pageTitle = getNavigationPageTitle(pathname);

  const breadcrumbs = getBreadcrumbItems(pathname);

  function isActive(item: NavigationItem): boolean {
    return isNavigationItemActive(pathname, item);
  }

  return {
    pathname,

    activeItem,

    pageTitle,

    breadcrumbs,

    isHome: pathname === "/",

    isActive,
  };
}
