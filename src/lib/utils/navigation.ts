import {
  ALL_NAVIGATION_ITEMS,
} from "@/config/navigation.config";

import type {
  BreadcrumbItem,
  NavigationItem,
  NavigationPath,
  SidebarPreference,
} from "@/types/navigation";

export function normalizePathname(
  pathname: string,
): string {
  const pathWithoutQuery =
    pathname.split(/[?#]/, 1)[0] ?? "/";

  const normalizedPath =
    pathWithoutQuery.replace(/\/+$/, "");

  return normalizedPath || "/";
}

export function isNavigationItemActive(
  pathname: string,
  item: NavigationItem,
): boolean {
  const currentPath =
    normalizePathname(pathname);

  const targetPath =
    normalizePathname(item.href);

  if (
    item.match === "exact" ||
    targetPath === "/"
  ) {
    return currentPath === targetPath;
  }

  return (
    currentPath === targetPath ||
    currentPath.startsWith(`${targetPath}/`)
  );
}

export function getActiveNavigationItem(
  pathname: string,
): NavigationItem | undefined {
  const matchingItems =
    ALL_NAVIGATION_ITEMS.filter((item) =>
      isNavigationItemActive(pathname, item),
    );

  return matchingItems.sort(
    (first, second) =>
      second.href.length - first.href.length,
  )[0];
}

export function getNavigationPageTitle(
  pathname: string,
): string {
  const activeItem =
    getActiveNavigationItem(pathname);

  return activeItem?.label ?? "Portfolio";
}

export function isSidebarPreference(
  value: unknown,
): value is SidebarPreference {
  return (
    value === "expanded" ||
    value === "collapsed"
  );
}

export function isNavigationItemAvailable(
  item: NavigationItem,
): boolean {
  return item.availability === "available";
}

function formatPathSegment(
  segment: string,
): string {
  let decodedSegment = segment;

  try {
    decodedSegment =
      decodeURIComponent(segment);
  } catch {
    // Preserve malformed URL segments safely.
  }

  return decodedSegment
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (character) =>
      character.toUpperCase(),
    );
}

export function getBreadcrumbItems(
  pathname: string,
): readonly BreadcrumbItem[] {
  const normalizedPath =
    normalizePathname(pathname);

  if (normalizedPath === "/") {
    return [
      {
        label: "Home",
      },
    ];
  }

  const breadcrumbs: BreadcrumbItem[] = [
    {
      label: "Home",
      href: "/",
    },
  ];

  const activeItem =
    getActiveNavigationItem(normalizedPath);

  if (!activeItem) {
    breadcrumbs.push({
      label: "Portfolio",
    });

    return breadcrumbs;
  }

  if (normalizedPath === activeItem.href) {
    breadcrumbs.push({
      label: activeItem.label,
    });

    return breadcrumbs;
  }

  breadcrumbs.push({
    label: activeItem.label,
    href: activeItem.href,
  });

  const remainingPath =
    normalizedPath.slice(
      activeItem.href.length,
    );

  const segments = remainingPath
    .split("/")
    .filter(Boolean);

  let accumulatedPath: NavigationPath =
    activeItem.href;

  segments.forEach((segment, index) => {
    accumulatedPath =
      `${accumulatedPath}/${segment}`;

    const isLastSegment =
      index === segments.length - 1;

    breadcrumbs.push({
      label: formatPathSegment(segment),

      ...(isLastSegment
        ? {}
        : {
            href: accumulatedPath,
          }),
    });
  });

  return breadcrumbs;
}
