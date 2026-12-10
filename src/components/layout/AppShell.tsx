import type { ReactNode } from "react";

import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileNavigation from "@/components/layout/MobileNavigation";

import { NAVIGATION_CONFIG } from "@/config/navigation.config";

interface AppShellProps {
  readonly children: ReactNode;
}

export default function AppShell({ children }: AppShellProps) {
  return (
    <div className="portfolio-app-shell">
      <Sidebar />

      <div className="portfolio-app-workspace">
        <Header />

        <main id={NAVIGATION_CONFIG.mainContentId} className="portfolio-main-content" tabIndex={-1}>
          {children}
        </main>

        <Footer />
      </div>

      <MobileNavigation />
    </div>
  );
}
