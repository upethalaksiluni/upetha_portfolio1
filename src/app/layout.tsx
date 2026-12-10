import type { Metadata } from "next";
import type { ReactNode } from "react";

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
    <html lang="en" data-theme="dark">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>

        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
