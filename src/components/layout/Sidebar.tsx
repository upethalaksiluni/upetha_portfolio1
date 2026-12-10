"use client";

import { PanelLeftClose, PanelLeftOpen, MapPin } from "lucide-react";

import { FaGithub } from "react-icons/fa6";

import NavigationBrand from "@/components/navigation/NavigationBrand";

import NavigationGroup from "@/components/navigation/NavigationGroup";

import { NAVIGATION_CONFIG, NAVIGATION_GROUPS } from "@/config/navigation.config";

import { SITE_CONFIG } from "@/config/site.config";

import { useNavigation } from "@/hooks/useNavigation";

import { useActiveRoute } from "@/hooks/useActiveRoute";

import { useHydrated } from "@/hooks/useHydrated";

/**
 * Persistent desktop portfolio sidebar.
 *
 * Supports:
 * - Expanded and collapsed layouts.
 * - Centrally configured navigation groups.
 * - Active route highlighting.
 * - Persistent sidebar preferences.
 * - Hydration-safe interactive controls.
 * - Professional identity and social links.
 */
export default function Sidebar() {
  const { isSidebarCollapsed, toggleSidebar } = useNavigation();

  const { pathname } = useActiveRoute();

  const isHydrated = useHydrated();

  const { city, country } = SITE_CONFIG.identity.location;

  const locationLabel = `${city}, ${country}`;

  const toggleLabel = isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar";

  const ToggleIcon = isSidebarCollapsed ? PanelLeftOpen : PanelLeftClose;

  function handleSidebarToggle(): void {
    if (!isHydrated) {
      return;
    }

    toggleSidebar();
  }

  return (
    <aside
      className="portfolio-sidebar"
      data-collapsed={isSidebarCollapsed}
      data-hydrated={isHydrated}
      aria-label="Portfolio sidebar"
    >
      {/* Sidebar branding */}

      <div className="sidebar-header">
        <NavigationBrand collapsed={isSidebarCollapsed} />
      </div>

      {/* Sidebar collapse and expand control */}

      <div className="sidebar-control">
        <button
          type="button"
          className="sidebar-toggle"
          aria-label={toggleLabel}
          aria-expanded={!isSidebarCollapsed}
          aria-controls={NAVIGATION_CONFIG.desktopNavigationId}
          title={toggleLabel}
          disabled={!isHydrated}
          onClick={handleSidebarToggle}
        >
          <ToggleIcon size={20} aria-hidden="true" />

          {!isSidebarCollapsed && <span>Collapse sidebar</span>}
        </button>
      </div>

      {/* Primary navigation */}

      <nav
        id={NAVIGATION_CONFIG.desktopNavigationId}
        className="sidebar-navigation"
        aria-label="Primary navigation"
      >
        {NAVIGATION_GROUPS.map((group) => (
          <NavigationGroup
            key={group.id}
            group={group}
            pathname={pathname}
            collapsed={isSidebarCollapsed}
          />
        ))}
      </nav>

      {/* Sidebar footer */}

      <div className="sidebar-footer">
        {!isSidebarCollapsed && (
          <div className="sidebar-profile-status">
            {SITE_CONFIG.availability.isOpenToOpportunities && (
              <div className="sidebar-availability">
                <span className="sidebar-availability-dot" aria-hidden="true" />

                <span>{SITE_CONFIG.availability.label}</span>
              </div>
            )}

            <div className="sidebar-location">
              <MapPin size={15} aria-hidden="true" />

              <span>{locationLabel}</span>
            </div>
          </div>
        )}

        {/* Professional social links */}

        <div className="sidebar-footer-links">
          <a
            href={SITE_CONFIG.social.github.url}
            target="_blank"
            rel="noopener noreferrer"
            className="sidebar-social-link"
            aria-label="GitHub profile - opens in a new tab"
            title="GitHub profile"
          >
            <FaGithub size={20} aria-hidden="true" focusable="false" />
          </a>
        </div>

        {/* Application version */}

        {!isSidebarCollapsed && (
          <span className="sidebar-version">Portfolio v{SITE_CONFIG.application.version}</span>
        )}
      </div>
    </aside>
  );
}
