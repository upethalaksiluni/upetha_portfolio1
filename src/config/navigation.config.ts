import type {
  NavigationGroup,
  NavigationItem,
  SidebarPreference,
} from "@/types/navigation";

export const NAVIGATION_CONFIG = {
  storageKey: "upetha-portfolio-sidebar",

  defaultSidebarPreference:
    "expanded" as SidebarPreference,

  desktopBreakpoint: 1024,

  desktopMediaQuery: "(min-width: 1024px)",

  sidebarExpandedWidth: 260,

  sidebarCollapsedWidth: 72,

  headerHeight: 72,

  mobileNavigationId:
    "portfolio-mobile-navigation",

  desktopNavigationId:
    "portfolio-desktop-navigation",

  mainContentId: "main-content",
} as const;

export const NAVIGATION_GROUPS = [
  {
    id: "overview",
    label: "Overview",

    items: [
      {
        id: "home",
        label: "Home",
        href: "/",
        icon: "home",
        description: "Professional portfolio overview.",
        match: "exact",
        availability: "available",
      },
      {
        id: "about",
        label: "About",
        href: "/about",
        icon: "about",
        description:
          "Professional background and engineering interests.",
        match: "prefix",
        availability: "planned",
      },
      {
        id: "experience",
        label: "Experience",
        href: "/experience",
        icon: "experience",
        description:
          "Professional employment and industry experience.",
        match: "prefix",
        availability: "planned",
      },
      {
        id: "skills",
        label: "Skills",
        href: "/skills",
        icon: "skills",
        description:
          "Technical and multidisciplinary professional skills.",
        match: "prefix",
        availability: "planned",
      },
    ],
  },

  {
    id: "engineering",
    label: "Engineering",

    items: [
      {
        id: "projects",
        label: "Projects",
        href: "/projects",
        icon: "projects",
        description:
          "Software engineering projects and case studies.",
        match: "prefix",
        availability: "planned",
      },
      {
        id: "contributions",
        label: "Contributions",
        href: "/contributions",
        icon: "contributions",
        description:
          "Professional engineering contributions.",
        match: "prefix",
        availability: "planned",
      },
      {
        id: "research",
        label: "Research",
        href: "/research",
        icon: "research",
        description:
          "Academic research and technology innovation.",
        match: "prefix",
        availability: "planned",
      },
      {
        id: "github",
        label: "GitHub",
        href: "/github",
        icon: "github",
        description:
          "Public repositories and development activity.",
        match: "prefix",
        availability: "planned",
      },
    ],
  },

  {
    id: "professional",
    label: "Professional",

    items: [
      {
        id: "education",
        label: "Education",
        href: "/education",
        icon: "education",
        description:
          "Academic qualifications and education.",
        match: "prefix",
        availability: "planned",
      },
      {
        id: "credentials",
        label: "Credentials",
        href: "/credentials",
        icon: "credentials",
        description:
          "Certifications and professional development.",
        match: "prefix",
        availability: "planned",
      },
      {
        id: "leadership",
        label: "Leadership",
        href: "/leadership",
        icon: "leadership",
        description:
          "Leadership and collaborative experience.",
        match: "prefix",
        availability: "planned",
      },
      {
        id: "services",
        label: "Services",
        href: "/services",
        icon: "services",
        description:
          "Professional technology services and capabilities.",
        match: "prefix",
        availability: "planned",
      },
    ],
  },

  {
    id: "connect",
    label: "Connect",

    items: [
      {
        id: "resume",
        label: "Resume",
        href: "/resume",
        icon: "resume",
        description:
          "Professional CVs and career documents.",
        match: "prefix",
        availability: "planned",
      },
      {
        id: "contact",
        label: "Contact",
        href: "/contact",
        icon: "contact",
        description:
          "Professional communication and opportunities.",
        match: "prefix",
        availability: "planned",
      },
    ],
  },
] as const satisfies readonly NavigationGroup[];

export const NAVIGATION_ITEMS: readonly NavigationItem[] =
  NAVIGATION_GROUPS.flatMap(
    (group): readonly NavigationItem[] => group.items,
  );

export const PRIVACY_NAVIGATION_ITEM = {
  id: "privacy",
  label: "Privacy",
  href: "/privacy",
  icon: "privacy",
  description:
    "Portfolio privacy and information handling.",
  match: "exact",
  availability: "planned",
} as const satisfies NavigationItem;

export const FOOTER_NAVIGATION_ITEMS:
  readonly NavigationItem[] = [
    ...NAVIGATION_ITEMS.filter((item) =>
      [
        "about",
        "projects",
        "research",
        "services",
        "resume",
        "contact",
      ].includes(item.id),
    ),

    PRIVACY_NAVIGATION_ITEM,
  ];

export const ALL_NAVIGATION_ITEMS:
  readonly NavigationItem[] = [
    ...NAVIGATION_ITEMS,
    PRIVACY_NAVIGATION_ITEM,
  ];
