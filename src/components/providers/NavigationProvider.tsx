"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { NAVIGATION_CONFIG } from "@/config/navigation.config";

import {
  getBrowserMediaQuery,
  matchesBrowserMediaQuery,
  readMediaQueryMatches,
  subscribeToMediaQuery,
} from "@/lib/utils/browser-media-query";

import {
  getServerSidebarPreference,
  getSidebarPreference,
  saveSidebarPreference,
  subscribeToSidebarPreference,
} from "@/lib/utils/sidebar-storage";

import type { NavigationContextValue, SidebarPreference } from "@/types/navigation";

export const NavigationContext = createContext<NavigationContextValue | undefined>(undefined);

interface NavigationProviderProps {
  readonly children: ReactNode;
}

/**
 * Resolve the desktop breakpoint using the current viewport.
 *
 * Used as a fallback when matchMedia is unavailable,
 * malformed or inaccessible.
 */
function getDesktopViewportFallback(): boolean {
  if (typeof window === "undefined") {
    return true;
  }

  try {
    const viewportWidth = window.innerWidth;

    if (typeof viewportWidth === "number" && Number.isFinite(viewportWidth) && viewportWidth > 0) {
      return viewportWidth >= NAVIGATION_CONFIG.desktopBreakpoint;
    }

    const documentWidth = document.documentElement.clientWidth;

    if (typeof documentWidth === "number" && Number.isFinite(documentWidth) && documentWidth > 0) {
      return documentWidth >= NAVIGATION_CONFIG.desktopBreakpoint;
    }
  } catch {
    // Prevent opening a mobile drawer when the viewport
    // cannot be determined safely.
  }

  return true;
}

/**
 * Resolve the current desktop viewport state.
 *
 * The shared media-query utility remains the primary
 * browser capability interface.
 */
function isDesktopViewport(): boolean {
  return matchesBrowserMediaQuery(
    NAVIGATION_CONFIG.desktopMediaQuery,
    getDesktopViewportFallback(),
  );
}

export default function NavigationProvider({ children }: NavigationProviderProps) {
  const sidebarPreference = useSyncExternalStore(
    subscribeToSidebarPreference,
    getSidebarPreference,
    getServerSidebarPreference,
  );

  const [isMobileNavigationOpen, setIsMobileNavigationOpen] = useState(false);

  const isSidebarCollapsed = sidebarPreference === "collapsed";

  const setSidebarPreference = useCallback((preference: SidebarPreference) => {
    saveSidebarPreference(preference);
  }, []);

  const toggleSidebar = useCallback(() => {
    const currentPreference = getSidebarPreference();

    const nextPreference: SidebarPreference =
      currentPreference === "expanded" ? "collapsed" : "expanded";

    saveSidebarPreference(nextPreference);
  }, []);

  const openMobileNavigation = useCallback(() => {
    if (isDesktopViewport()) {
      setIsMobileNavigationOpen(false);

      return;
    }

    setIsMobileNavigationOpen(true);
  }, []);

  const closeMobileNavigation = useCallback(() => {
    setIsMobileNavigationOpen(false);
  }, []);

  const toggleMobileNavigation = useCallback(() => {
    if (isDesktopViewport()) {
      setIsMobileNavigationOpen(false);

      return;
    }

    setIsMobileNavigationOpen((currentState) => !currentState);
  }, []);

  useEffect(() => {
    let active = true;

    const desktopMediaQuery = getBrowserMediaQuery(NAVIGATION_CONFIG.desktopMediaQuery);

    /**
     * Media-query changes use the subscribed query.
     * The viewport provides the fallback when its
     * matches property cannot be read.
     */
    function handleMediaQueryChange(): void {
      if (!active) {
        return;
      }

      const isDesktop = readMediaQueryMatches(desktopMediaQuery, getDesktopViewportFallback());

      if (isDesktop) {
        closeMobileNavigation();
      }
    }

    /**
     * Resize provides a secondary synchronization path
     * when media-query listener registration is unsupported.
     *
     * Resolve the current query again so browser capability
     * recovery can be recognized.
     */
    function handleViewportResize(): void {
      if (!active) {
        return;
      }

      if (isDesktopViewport()) {
        closeMobileNavigation();
      }
    }

    const unsubscribeMediaQuery = subscribeToMediaQuery(desktopMediaQuery, handleMediaQueryChange);

    try {
      window.addEventListener("resize", handleViewportResize);
    } catch {
      // Media-query synchronization remains available
      // when resize listener registration fails.
    }

    return () => {
      if (!active) {
        return;
      }

      active = false;

      unsubscribeMediaQuery();

      try {
        window.removeEventListener("resize", handleViewportResize);
      } catch {
        // Logical cleanup prevents stale callbacks
        // from updating the unmounted provider.
      }
    };
  }, [closeMobileNavigation]);

  const contextValue = useMemo<NavigationContextValue>(
    () => ({
      sidebarPreference,
      isSidebarCollapsed,
      isMobileNavigationOpen,
      setSidebarPreference,
      toggleSidebar,
      openMobileNavigation,
      closeMobileNavigation,
      toggleMobileNavigation,
    }),
    [
      sidebarPreference,
      isSidebarCollapsed,
      isMobileNavigationOpen,
      setSidebarPreference,
      toggleSidebar,
      openMobileNavigation,
      closeMobileNavigation,
      toggleMobileNavigation,
    ],
  );

  return <NavigationContext.Provider value={contextValue}>{children}</NavigationContext.Provider>;
}
