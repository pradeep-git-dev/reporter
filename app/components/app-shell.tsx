"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppearanceSelector } from "./appearance";
import { Icon, type IconName } from "./ui-icon";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const inBuilder = pathname === "/builder";
  const links: { href: string; text: string; icon: IconName; active: boolean }[] = [
    { href: "/", text: "Home", icon: "home", active: !inBuilder },
    { href: "/#reports", text: "Reports", icon: "file", active: inBuilder },
    { href: "/#templates", text: "Templates", icon: "templates", active: false },
  ];
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true"><Icon name="book" /></span><span>Reporter<small>Academic workspace</small></span></Link>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {links.map(link => <Link key={link.text} href={link.href} aria-current={link.active ? "page" : undefined}><Icon name={link.icon} />{link.text}</Link>)}
        </nav>
        <div className="sidebar-bottom">
          <AppearanceSelector />
          <div className="sidebar-note"><Icon name="check" /> Drafts saved on this device</div>
        </div>
      </aside>
      <div className="app-content">{children}</div>
    </div>
  );
}
