export type NavigationIconName =
  | "home"
  | "about"
  | "experience"
  | "skills"
  | "projects"
  | "contributions"
  | "research"
  | "github"
  | "education"
  | "credentials"
  | "leadership"
  | "services"
  | "resume"
  | "contact"
  | "privacy";

export type NavigationGroupId =
  | "overview"
  | "engineering"
  | "professional"
  | "connect";

export type NavigationItemId = NavigationIconName;

export type NavigationPath = `/${string}`;

export type NavigationMatchMode =
  | "exact"
  | "prefix";

export type NavigationAvailability =
  | "available"
  | "planned";

export type SidebarPreference =
  | "expanded"
  | "collapsed";

export interface NavigationItem {
  readonly id: NavigationItemId;

  readonly label: string;

  readonly href: NavigationPath;

  readonly icon: NavigationIconName;

  readonly description: string;

  readonly match: NavigationMatchMode;

  readonly availability: NavigationAvailability;
}

export interface NavigationGroup {
  readonly id: NavigationGroupId;

  readonly label: string;

  readonly items: readonly NavigationItem[];
}

export interface NavigationContextValue {
  readonly sidebarPreference: SidebarPreference;

  readonly isSidebarCollapsed: boolean;

  readonly isMobileNavigationOpen: boolean;

  readonly setSidebarPreference: (
    preference: SidebarPreference,
  ) => void;

  readonly toggleSidebar: () => void;

  readonly openMobileNavigation: () => void;

  readonly closeMobileNavigation: () => void;

  readonly toggleMobileNavigation: () => void;
}

export interface BreadcrumbItem {
  readonly label: string;

  readonly href?: NavigationPath;
}
