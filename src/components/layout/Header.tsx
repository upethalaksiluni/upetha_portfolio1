"use client";

import { Menu } from "lucide-react";

import Breadcrumbs from "@/components/navigation/Breadcrumbs";
import ThemeSwitcher from "@/components/ui/ThemeSwitcher";

import { NAVIGATION_CONFIG } from "@/config/navigation.config";

import { useNavigation } from "@/hooks/useNavigation";
import { useActiveRoute } from "@/hooks/useActiveRoute";

/**
 * Global portfolio application header.
 *
 * Responsibilities:
 * - Provide mobile navigation access.
 * - Display the active page title.
 * - Render breadcrumbs on non-homepage routes.
 * - Provide global theme controls.
 */
export default function Header() {
  const { isMobileNavigationOpen, openMobileNavigation } = useNavigation();

  const { pageTitle, pathname } = useActiveRoute();

  return (
    <header className="portfolio-header">
      <div className="portfolio-header-inner">
        <div className="header-navigation">
          <button
            type="button"
            className="header-mobile-menu"
            aria-label="Open navigation menu"
            aria-haspopup="dialog"
            aria-expanded={isMobileNavigationOpen}
            aria-controls={NAVIGATION_CONFIG.mobileNavigationId}
            onClick={openMobileNavigation}
          >
            <Menu size={22} aria-hidden="true" />
          </button>

          <div className="header-route-information">
            <span className="header-page-title">{pageTitle}</span>

            {pathname !== "/" && <Breadcrumbs className="header-breadcrumbs" />}
          </div>
        </div>

        <div className="header-actions">
          <ThemeSwitcher />
        </div>
      </div>
    </header>
  );
}
