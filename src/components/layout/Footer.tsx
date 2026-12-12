import Link from "next/link";

import { ArrowUpRight } from "lucide-react";

import { FaGithub } from "react-icons/fa6";

import { FOOTER_NAVIGATION_ITEMS } from "@/config/navigation.config";

import { SITE_CONFIG } from "@/config/site.config";

import { isNavigationItemAvailable } from "@/lib/utils/navigation";

export default function Footer() {
  const availableLinks = FOOTER_NAVIGATION_ITEMS.filter(isNavigationItemAvailable);

  return (
    <footer className="portfolio-footer">
      <div className="portfolio-footer-inner">
        <div className="footer-main">
          <div className="footer-identity">
            <Link href="/" prefetch={false} className="footer-brand">
              <span className="footer-brand-mark" aria-hidden="true">
                {SITE_CONFIG.identity.initials}
              </span>

              <span>{SITE_CONFIG.identity.name}</span>
            </Link>

            <p className="footer-professional-title">{SITE_CONFIG.identity.professionalTitle}</p>

            <p className="footer-description">{SITE_CONFIG.identity.description}</p>
          </div>

          <div className="footer-navigation">
            <h2 className="footer-heading">Explore</h2>

            <nav aria-label="Footer navigation">
              <ul className="footer-links">
                <li>
                  <Link href="/" prefetch={false}>
                    Home
                  </Link>
                </li>

                {availableLinks.map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} prefetch={item.href === "/" ? false : undefined}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="footer-connect">
            <h2 className="footer-heading">Connect</h2>

            <a
              href={SITE_CONFIG.social.github.url}
              target="_blank"
              rel="noopener noreferrer"
              className="footer-social-link"
              aria-label="Visit GitHub"
            >
              <FaGithub size={18} aria-hidden="true" />

              <span>GitHub</span>

              <ArrowUpRight size={14} aria-hidden="true" />
            </a>

            <p className="footer-location">
              {SITE_CONFIG.identity.location.city}, {SITE_CONFIG.identity.location.country}
            </p>

            {SITE_CONFIG.availability.isOpenToOpportunities && (
              <p className="footer-availability">
                <span className="sidebar-availability-dot" aria-hidden="true" />

                {SITE_CONFIG.availability.label}
              </p>
            )}
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            &copy; {new Date().getUTCFullYear()} {SITE_CONFIG.identity.name}. All rights reserved.
          </span>

          <span className="footer-engineering-label">{SITE_CONFIG.identity.brandName}</span>

          {!SITE_CONFIG.application.isPublicRelease && (
            <span className="footer-version">
              Development build · v{SITE_CONFIG.application.version}
            </span>
          )}
        </div>
      </div>
    </footer>
  );
}
