import type { Metadata } from "next";
import type { ReactNode } from "react";

import AppShell from "@/components/layout/AppShell";

import ThemeProvider from "@/components/providers/ThemeProvider";
import NavigationProvider from "@/components/providers/NavigationProvider";
import AnimationProvider from "@/components/providers/AnimationProvider";

import { SITE_CONFIG } from "@/config/site.config";

import { NAVIGATION_CONFIG } from "@/config/navigation.config";

import { THEME_CONFIG, THEME_INITIALIZATION_SCRIPT } from "@/config/theme.config";

import { ANIMATION_CONFIG, ANIMATION_INITIALIZATION_SCRIPT } from "@/config/animation.config";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: SITE_CONFIG.metadata.defaultTitle,

    template: SITE_CONFIG.metadata.titleTemplate,
  },

  description: SITE_CONFIG.identity.description,

  applicationName: SITE_CONFIG.application.name,

  authors: [
    {
      name: SITE_CONFIG.identity.name,
    },
  ],

  creator: SITE_CONFIG.identity.name,

  keywords: [...SITE_CONFIG.metadata.keywords],

  robots: {
    index: false,
    follow: false,
  },
};

interface RootLayoutProps {
  readonly children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html
      lang={SITE_CONFIG.application.language}
      data-theme={THEME_CONFIG.defaultResolvedTheme}
      data-theme-preference={THEME_CONFIG.defaultPreference}
      data-animation-preference={ANIMATION_CONFIG.defaultPreference}
      data-motion="reduced"
      suppressHydrationWarning
    >
      <head>
        <script
          id="portfolio-theme-initialization"
          dangerouslySetInnerHTML={{
            __html: THEME_INITIALIZATION_SCRIPT,
          }}
        />

        <script
          id="portfolio-animation-initialization"
          dangerouslySetInnerHTML={{
            __html: ANIMATION_INITIALIZATION_SCRIPT,
          }}
        />
      </head>

      <body>
        <ThemeProvider>
          <NavigationProvider>
            <AnimationProvider>
              <a className="skip-link" href={`#${NAVIGATION_CONFIG.mainContentId}`} tabIndex={0}>
                Skip to main content
              </a>

              <AppShell>{children}</AppShell>
            </AnimationProvider>
          </NavigationProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
