export type MediaQueryCleanup = () => void;

type MediaQueryChangeListener = () => void;

/**
 * Safely obtain a browser media query.
 *
 * Returns null when the browser API is unavailable,
 * malformed or inaccessible.
 */
export function getBrowserMediaQuery(query: string): MediaQueryList | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    if (typeof window.matchMedia !== "function") {
      return null;
    }

    const mediaQuery = window.matchMedia(query);

    if (!mediaQuery || typeof mediaQuery.matches !== "boolean") {
      return null;
    }

    return mediaQuery;
  } catch {
    return null;
  }
}

/**
 * Read a media-query result without allowing browser
 * API failures to interrupt application rendering.
 */
export function readMediaQueryMatches(
  mediaQuery: MediaQueryList | null,
  fallback: boolean,
): boolean {
  try {
    const matches = mediaQuery?.matches;

    return typeof matches === "boolean" ? matches : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Resolve a media query with a caller-defined fallback.
 */
export function matchesBrowserMediaQuery(query: string, fallback: boolean): boolean {
  return readMediaQueryMatches(getBrowserMediaQuery(query), fallback);
}

/**
 * Register a media-query change listener.
 *
 * Each registration attempt owns an independent
 * callback guard. Failed modern registrations
 * cannot remain logically active when the legacy
 * registration path is attempted.
 */
export function subscribeToMediaQuery(
  mediaQuery: MediaQueryList | null,
  onChange: MediaQueryChangeListener,
): MediaQueryCleanup {
  if (!mediaQuery) {
    return () => {};
  }

  /**
   * Attempt the modern EventTarget API.
   */
  try {
    if (
      typeof mediaQuery.addEventListener === "function" &&
      typeof mediaQuery.removeEventListener === "function"
    ) {
      let active = true;

      const listener = (): void => {
        if (active) {
          onChange();
        }
      };

      try {
        mediaQuery.addEventListener("change", listener);

        return () => {
          if (!active) {
            return;
          }

          active = false;

          try {
            mediaQuery.removeEventListener("change", listener);
          } catch {
            // Logical cleanup remains effective.
          }
        };
      } catch {
        active = false;

        try {
          mediaQuery.removeEventListener("change", listener);
        } catch {
          // The failed callback remains inactive.
        }
      }
    }
  } catch {
    // Attempt legacy registration.
  }

  /**
   * Attempt the legacy MediaQueryList API.
   */
  try {
    if (
      typeof mediaQuery.addListener === "function" &&
      typeof mediaQuery.removeListener === "function"
    ) {
      let active = true;

      const listener = (): void => {
        if (active) {
          onChange();
        }
      };

      try {
        mediaQuery.addListener(listener);

        return () => {
          if (!active) {
            return;
          }

          active = false;

          try {
            mediaQuery.removeListener(listener);
          } catch {
            // Logical cleanup remains effective.
          }
        };
      } catch {
        active = false;

        try {
          mediaQuery.removeListener(listener);
        } catch {
          // The failed callback remains inactive.
        }
      }
    }
  } catch {
    // Continue without media-query change events.
  }

  return () => {};
}
