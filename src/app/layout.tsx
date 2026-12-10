import type { Metadata } from "next";
import type { ReactNode } from "react";

import ThemeProvider from "@/components/providers/ThemeProvider";

import {
  THEME_CONFIG,
  THEME_INITIALIZATION_SCRIPT,
} from "@/config/theme.config";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Upetha Laksiluni | Software Engineer",
    template: "%s | Upetha Laksiluni",
  },

  description:
    "Professional portfolio of Upetha Laksiluni, featuring software engineering, full-stack development, backend systems, research and technology innovation.",

  applicationName: "Upetha Laksiluni Portfolio",

  authors: [
    {
      name: "Upetha Laksiluni",
    },
  ],

  creator: "Upetha Laksiluni",

  robots: {
    index: false,
    follow: false,
  },
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({
  children,
}: Readonly<RootLayoutProps>) {
  return (
    <html
      lang="en"
      data-theme={THEME_CONFIG.defaultResolvedTheme}
      data-theme-preference={
        THEME_CONFIG.defaultPreference
      }
      suppressHydrationWarning
    >
      <head>
        <script
          id="portfolio-theme-initialization"
          dangerouslySetInnerHTML={{
            __html: THEME_INITIALIZATION_SCRIPT,
          }}
        />
      </head>

      <body>
        <ThemeProvider>
          <a
            className="skip-link"
            href="#main-content"
          >
            Skip to main content
          </a>

          <main
            id="main-content"
            tabIndex={-1}
          >
            {children}
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
