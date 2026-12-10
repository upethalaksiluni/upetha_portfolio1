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

import {
  NAVIGATION_CONFIG,
} from "@/config/navigation.config";

import {
  getServerSidebarPreference,
  getSidebarPreference,
  saveSidebarPreference,
  subscribeToSidebarPreference,
} from "@/lib/utils/sidebar-storage";

import type {
  NavigationContextValue,
  SidebarPreference,
} from "@/types/navigation";

export const NavigationContext =
  createContext<NavigationContextValue | undefined>(
    undefined,
  );

interface NavigationProviderProps {
  readonly children: ReactNode;
}

export default function NavigationProvider({
  children,
}: NavigationProviderProps) {
  const sidebarPreference = useSyncExternalStore(
    subscribeToSidebarPreference,
    getSidebarPreference,
    getServerSidebarPreference,
  );

  const [
    isMobileNavigationOpen,
    setIsMobileNavigationOpen,
  ] = useState(false);

  const isSidebarCollapsed =
    sidebarPreference === "collapsed";

  const setSidebarPreference = useCallback(
    (preference: SidebarPreference) => {
      saveSidebarPreference(preference);
    },
    [],
  );

  const toggleSidebar = useCallback(() => {
    const currentPreference =
      getSidebarPreference();

    const nextPreference: SidebarPreference =
      currentPreference === "expanded"
        ? "collapsed"
        : "expanded";

    saveSidebarPreference(nextPreference);
  }, []);

  const openMobileNavigation = useCallback(() => {
    if (
      window.matchMedia(
        NAVIGATION_CONFIG.desktopMediaQuery,
      ).matches
    ) {
      return;
    }

    setIsMobileNavigationOpen(true);
  }, []);

  const closeMobileNavigation = useCallback(() => {
    setIsMobileNavigationOpen(false);
  }, []);

  const toggleMobileNavigation = useCallback(() => {
    if (
      window.matchMedia(
        NAVIGATION_CONFIG.desktopMediaQuery,
      ).matches
    ) {
      setIsMobileNavigationOpen(false);

      return;
    }

    setIsMobileNavigationOpen(
      (currentState) => !currentState,
    );
  }, []);

  useEffect(() => {
    const desktopMediaQuery =
      window.matchMedia(
        NAVIGATION_CONFIG.desktopMediaQuery,
      );

    function handleViewportChange(
      event: MediaQueryListEvent,
    ): void {
      if (event.matches) {
        closeMobileNavigation();
      }
    }

    desktopMediaQuery.addEventListener(
      "change",
      handleViewportChange,
    );

    return () => {
      desktopMediaQuery.removeEventListener(
        "change",
        handleViewportChange,
      );
    };
  }, [closeMobileNavigation]);

  const contextValue =
    useMemo<NavigationContextValue>(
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

  return (
    <NavigationContext.Provider
      value={contextValue}
    >
      {children}
    </NavigationContext.Provider>
  );
}
