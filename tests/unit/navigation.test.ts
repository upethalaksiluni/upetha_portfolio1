import {
  describe,
  expect,
  it,
} from "vitest";

import {
  ALL_NAVIGATION_ITEMS,
  FOOTER_NAVIGATION_ITEMS,
  NAVIGATION_CONFIG,
  NAVIGATION_GROUPS,
  NAVIGATION_ITEMS,
} from "../../src/config/navigation.config";

import {
  getActiveNavigationItem,
  getBreadcrumbItems,
  getNavigationPageTitle,
  isNavigationItemActive,
  isNavigationItemAvailable,
  isSidebarPreference,
  normalizePathname,
} from "../../src/lib/utils/navigation";

import {
  getServerSidebarPreference,
  getSidebarPreference,
} from "../../src/lib/utils/sidebar-storage";

describe("Navigation configuration", () => {
  it("contains four primary navigation groups", () => {
    expect(NAVIGATION_GROUPS).toHaveLength(4);
  });

  it("contains fourteen primary navigation items", () => {
    expect(NAVIGATION_ITEMS).toHaveLength(14);
  });

  it("contains fifteen items including privacy", () => {
    expect(ALL_NAVIGATION_ITEMS).toHaveLength(15);
  });

  it("contains seven footer navigation items", () => {
    expect(FOOTER_NAVIGATION_ITEMS).toHaveLength(7);
  });

  it("uses unique navigation identifiers", () => {
    const identifiers =
      ALL_NAVIGATION_ITEMS.map(
        (item) => item.id,
      );

    expect(
      new Set(identifiers).size,
    ).toBe(identifiers.length);
  });

  it("uses unique navigation paths", () => {
    const paths =
      ALL_NAVIGATION_ITEMS.map(
        (item) => item.href,
      );

    expect(
      new Set(paths).size,
    ).toBe(paths.length);
  });

  it("uses the expected desktop breakpoint", () => {
    expect(
      NAVIGATION_CONFIG.desktopBreakpoint,
    ).toBe(1024);
  });

  it("uses consistent sidebar dimensions", () => {
    expect(
      NAVIGATION_CONFIG.sidebarExpandedWidth,
    ).toBe(260);

    expect(
      NAVIGATION_CONFIG.sidebarCollapsedWidth,
    ).toBe(72);
  });

  it("defines the home page as available", () => {
    const home =
      NAVIGATION_ITEMS.find(
        (item) => item.id === "home",
      );

    expect(home?.availability).toBe("available");
  });

  it("does not mark unfinished routes as available", () => {
    const unfinishedRoutes =
      ALL_NAVIGATION_ITEMS.filter(
        (item) => item.id !== "home",
      );

    expect(
      unfinishedRoutes.every(
        (item) =>
          item.availability === "planned",
      ),
    ).toBe(true);
  });
});

describe("Path normalization", () => {
  it("preserves the root path", () => {
    expect(
      normalizePathname("/"),
    ).toBe("/");
  });

  it("normalizes an empty path", () => {
    expect(
      normalizePathname(""),
    ).toBe("/");
  });

  it("removes trailing slashes", () => {
    expect(
      normalizePathname("/projects/"),
    ).toBe("/projects");
  });

  it("removes multiple trailing slashes", () => {
    expect(
      normalizePathname("/projects///"),
    ).toBe("/projects");
  });

  it("removes query parameters", () => {
    expect(
      normalizePathname(
        "/projects?category=backend",
      ),
    ).toBe("/projects");
  });

  it("removes URL fragments", () => {
    expect(
      normalizePathname(
        "/about#background",
      ),
    ).toBe("/about");
  });
});

describe("Active navigation detection", () => {
  it("recognizes the home page", () => {
    expect(
      getActiveNavigationItem("/")?.id,
    ).toBe("home");
  });

  it("recognizes a primary route", () => {
    expect(
      getActiveNavigationItem("/about")?.id,
    ).toBe("about");
  });

  it("recognizes project detail routes", () => {
    expect(
      getActiveNavigationItem(
        "/projects/skillbridge-ai",
      )?.id,
    ).toBe("projects");
  });

  it("recognizes research detail routes", () => {
    expect(
      getActiveNavigationItem(
        "/research/decoy-stego",
      )?.id,
    ).toBe("research");
  });

  it("recognizes service detail routes", () => {
    expect(
      getActiveNavigationItem(
        "/services/backend-development",
      )?.id,
    ).toBe("services");
  });

  it("does not match unrelated route prefixes", () => {
    expect(
      getActiveNavigationItem(
        "/projects-old",
      ),
    ).toBeUndefined();
  });

  it("does not match unknown routes", () => {
    expect(
      getActiveNavigationItem(
        "/unknown-route",
      ),
    ).toBeUndefined();
  });

  it("does not activate home on every route", () => {
    const home =
      NAVIGATION_ITEMS.find(
        (item) => item.id === "home",
      );

    if (!home) {
      throw new Error(
        "Home navigation item is missing.",
      );
    }

    expect(
      isNavigationItemActive(
        "/projects",
        home,
      ),
    ).toBe(false);
  });

  it("returns the correct primary page title", () => {
    expect(
      getNavigationPageTitle(
        "/projects/skillbridge-ai",
      ),
    ).toBe("Projects");
  });

  it("returns a safe title for unknown routes", () => {
    expect(
      getNavigationPageTitle(
        "/unknown-route",
      ),
    ).toBe("Portfolio");
  });
});

describe("Navigation availability", () => {
  it("recognizes an available route", () => {
    const home =
      NAVIGATION_ITEMS.find(
        (item) => item.id === "home",
      );

    if (!home) {
      throw new Error(
        "Home navigation item is missing.",
      );
    }

    expect(
      isNavigationItemAvailable(home),
    ).toBe(true);
  });

  it("recognizes a planned route", () => {
    const projects =
      NAVIGATION_ITEMS.find(
        (item) => item.id === "projects",
      );

    if (!projects) {
      throw new Error(
        "Projects navigation item is missing.",
      );
    }

    expect(
      isNavigationItemAvailable(projects),
    ).toBe(false);
  });
});

describe("Breadcrumb generation", () => {
  it("generates the home breadcrumb", () => {
    expect(
      getBreadcrumbItems("/"),
    ).toEqual([
      {
        label: "Home",
      },
    ]);
  });

  it("generates a primary page breadcrumb", () => {
    expect(
      getBreadcrumbItems("/about"),
    ).toEqual([
      {
        label: "Home",
        href: "/",
      },
      {
        label: "About",
      },
    ]);
  });

  it("generates a project detail breadcrumb", () => {
    expect(
      getBreadcrumbItems(
        "/projects/skillbridge-ai",
      ),
    ).toEqual([
      {
        label: "Home",
        href: "/",
      },
      {
        label: "Projects",
        href: "/projects",
      },
      {
        label: "Skillbridge Ai",
      },
    ]);
  });

  it("generates a fallback for unknown routes", () => {
    expect(
      getBreadcrumbItems("/unknown-route"),
    ).toEqual([
      {
        label: "Home",
        href: "/",
      },
      {
        label: "Portfolio",
      },
    ]);
  });

  it("handles malformed URL encoding safely", () => {
    expect(() =>
      getBreadcrumbItems(
        "/projects/%E0%A4%A",
      ),
    ).not.toThrow();
  });
});

describe("Sidebar preference validation", () => {
  it("accepts expanded preferences", () => {
    expect(
      isSidebarPreference("expanded"),
    ).toBe(true);
  });

  it("accepts collapsed preferences", () => {
    expect(
      isSidebarPreference("collapsed"),
    ).toBe(true);
  });

  it("rejects unsupported preferences", () => {
    expect(
      isSidebarPreference("unknown"),
    ).toBe(false);
  });

  it("rejects null preferences", () => {
    expect(
      isSidebarPreference(null),
    ).toBe(false);
  });

  it("rejects undefined preferences", () => {
    expect(
      isSidebarPreference(undefined),
    ).toBe(false);
  });

  it("rejects numeric preferences", () => {
    expect(
      isSidebarPreference(260),
    ).toBe(false);
  });
});

describe("Sidebar server-side storage safety", () => {
  it("provides the expanded server default", () => {
    expect(
      getServerSidebarPreference(),
    ).toBe("expanded");
  });

  it("returns a safe preference without window", () => {
    expect(
      getSidebarPreference(),
    ).toBe("expanded");
  });
});
