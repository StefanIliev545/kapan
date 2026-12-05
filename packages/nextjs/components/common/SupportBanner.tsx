const links = [
  { href: "https://discord.gg/Vjk6NhkxGv", label: "Discord" },
  { href: "https://x.com/KapanFinance", label: "Updates on X" },
  { href: "https://giveth.io/project/kapan-finance-defi-lending-management-protocol", label: "Support Kapan on Giveth" },
];

export function SupportBanner() {
  return (
    <nav aria-label="Kapan community" className="flex flex-wrap gap-x-5 gap-y-2 border-t border-base-content/10 pt-5 text-sm text-base-content/70">
      {links.map(({ href, label }) => (
        <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="hover:text-base-content hover:underline">
          {label}
        </a>
      ))}
    </nav>
  );
}

export default SupportBanner;
