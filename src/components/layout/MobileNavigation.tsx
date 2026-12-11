"use client";

import { useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";

import { X } from "lucide-react";

import NavigationBrand from "@/components/navigation/NavigationBrand";
import NavigationGroup from "@/components/navigation/NavigationGroup";

import { NAVIGATION_CONFIG, NAVIGATION_GROUPS } from "@/config/navigation.config";

import { SITE_CONFIG } from "@/config/site.config";

import { useNavigation } from "@/hooks/useNavigation";
import { useActiveRoute } from "@/hooks/useActiveRoute";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[contenteditable='true']",
  "[tabindex]",
].join(",");

/**
 * Returns visible and enabled elements that participate
 * in sequential keyboard navigation.
 */
function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => {
      const style = window.getComputedStyle(element);

      return (
        element.tabIndex >= 0 &&
        !element.matches(":disabled") &&
        !element.closest("[inert]") &&
        !element.closest('[aria-hidden="true"]') &&
        element.getAttribute("aria-disabled") !== "true" &&
        element.getClientRects().length > 0 &&
        style.visibility === "visible" &&
        style.display !== "none"
      );
    },
  );
}

/**
 * Responsive modal navigation drawer.
 *
 * Responsibilities:
 * - Render centrally configured navigation groups.
 * - Provide accessible modal navigation.
 * - Manage keyboard focus containment.
 * - Restore focus after dismissal.
 * - Lock and restore document scrolling.
 * - Support Escape and backdrop dismissal.
 * - Support independently scrollable navigation content.
 */
export default function MobileNavigation() {
  const { isMobileNavigationOpen, closeMobileNavigation } = useNavigation();

  const { pathname } = useActiveRoute();

  const dialogRef = useRef<HTMLDialogElement>(null);

  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const { city, country } = SITE_CONFIG.identity.location;

  const locationLabel = `${city}, ${country}`;

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog || !isMobileNavigationOpen) {
      return;
    }

    const previousFocusedElement =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const previousBodyOverflow = document.body.style.overflow;

    const previousRootOverflow = document.documentElement.style.overflow;

    if (!dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow = "hidden";

    document.documentElement.style.overflow = "hidden";

    closeButtonRef.current?.focus({
      preventScroll: true,
    });

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow = previousBodyOverflow;

      document.documentElement.style.overflow = previousRootOverflow;

      if (
        previousFocusedElement?.isConnected &&
        previousFocusedElement.getClientRects().length > 0 &&
        !previousFocusedElement.matches(":disabled")
      ) {
        previousFocusedElement.focus({
          preventScroll: true,
        });
      }
    };
  }, [isMobileNavigationOpen]);

  /**
   * Keeps forward and reverse keyboard navigation
   * within the open modal drawer.
   */
  function handleDialogKeyDown(event: KeyboardEvent<HTMLDialogElement>): void {
    if (event.key !== "Tab") {
      return;
    }

    const dialog = dialogRef.current;

    if (!dialog?.open) {
      return;
    }

    const focusableElements = getFocusableElements(dialog);

    const firstElement = focusableElements[0];

    const lastElement = focusableElements[focusableElements.length - 1];

    if (!firstElement || !lastElement) {
      event.preventDefault();

      closeButtonRef.current?.focus({
        preventScroll: true,
      });

      return;
    }

    const activeElement = document.activeElement;

    const activeElementIsFocusable =
      activeElement instanceof HTMLElement && focusableElements.includes(activeElement);

    if (!activeElementIsFocusable) {
      event.preventDefault();

      const target = event.shiftKey ? lastElement : firstElement;

      target.focus();

      return;
    }

    if (event.shiftKey && activeElement === firstElement) {
      event.preventDefault();

      lastElement.focus();

      return;
    }

    if (!event.shiftKey && activeElement === lastElement) {
      event.preventDefault();

      firstElement.focus();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      id={NAVIGATION_CONFIG.mobileNavigationId}
      className="mobile-navigation-dialog"
      aria-labelledby="mobile-navigation-title"
      onKeyDown={handleDialogKeyDown}
      onCancel={(event) => {
        event.preventDefault();

        closeMobileNavigation();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) {
          return;
        }

        const bounds = event.currentTarget.getBoundingClientRect();

        const clickedOutside =
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom;

        if (clickedOutside) {
          closeMobileNavigation();
        }
      }}
    >
      <div className="mobile-navigation-panel">
        <h2 id="mobile-navigation-title" className="sr-only">
          Portfolio navigation
        </h2>

        <div className="mobile-navigation-header">
          <NavigationBrand onNavigate={closeMobileNavigation} />

          <button
            ref={closeButtonRef}
            type="button"
            className="mobile-navigation-close"
            aria-label="Close navigation menu"
            onClick={closeMobileNavigation}
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <nav className="mobile-navigation-links" aria-label="Mobile primary navigation">
          {NAVIGATION_GROUPS.map((group) => (
            <NavigationGroup
              key={group.id}
              group={group}
              pathname={pathname}
              onNavigate={closeMobileNavigation}
            />
          ))}
        </nav>

        <div className="mobile-navigation-footer">
          <p className="mobile-navigation-brand">{SITE_CONFIG.identity.brandName}</p>

          <p className="mobile-navigation-location">{locationLabel}</p>

          {SITE_CONFIG.availability.isOpenToOpportunities && (
            <div className="mobile-navigation-availability">
              <span className="status-dot" aria-hidden="true" />

              <span>{SITE_CONFIG.availability.label}</span>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
