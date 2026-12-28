import Link from "next/link";

const SITE_LINKS = [
  { label: "Rates", href: "/rates" },
  { label: "Blog", href: "/blog" },
  { label: "Contracts", href: "/contracts" },
  { label: "License", href: "/license" },
  { label: "Privacy", href: "/privacy" },
];

/** The redesigned app adds two links the landing footer doesn't need (it is those pages' neighbour). */
const APP_SITE_LINKS = [{ label: "How it works", href: "/info" }, { label: "About", href: "/about" }, ...SITE_LINKS];

/** Moved here from components/common/SupportBanner.tsx, which the app no longer shows. */
const COMMUNITY_LINKS = [
  { label: "Follow on X", href: "https://x.com/KapanFinance" },
  { label: "Fund via Giveth", href: "https://giveth.io/project/kapan-finance-defi-lending-management-protocol" },
  { label: "Join the Discord", href: "https://discord.gg/Vjk6NhkxGv" },
];

interface FooterProps {
  /** "app" is the redesigned footer (docs/redesign/screens/positions.html); "site" is the landing one. */
  variant?: "site" | "app";
}

/**
 * Site footer with navigation links.
 * TODO: on phones the app's links should also sit at the bottom of the wallet menu
 * (docs/redesign/HANDOFF.md, "Smaller pages"); add them when the wallet menu is rebuilt.
 */
export const Footer = ({ variant = "site" }: FooterProps) => {
  if (variant === "app") {
    return (
      <footer className="px-[var(--k-gutter)] pb-8">
        <div className="border-k-line flex flex-wrap justify-between gap-x-8 gap-y-3 border-t pt-5">
          <span className="flex flex-wrap gap-x-6 gap-y-3">
            {COMMUNITY_LINKS.map(link => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-k-text hover:text-white"
              >
                {link.label}
              </a>
            ))}
          </span>
          <span className="flex flex-wrap gap-x-6 gap-y-3">
            {APP_SITE_LINKS.map(link => (
              <Link key={link.href} href={link.href} className="text-k-muted hover:text-k-text">
                {link.label}
              </Link>
            ))}
          </span>
        </div>
      </footer>
    );
  }

  return (
    <footer className="w-full py-6 text-center">
      <div className="text-base-content/60 flex justify-center gap-6 text-[10px] uppercase tracking-wider">
        {SITE_LINKS.map(link => (
          <Link key={link.href} href={link.href} className="hover:text-base-content/90 transition-colors">
            {link.label}
          </Link>
        ))}
      </div>
    </footer>
  );
};

export default Footer;
