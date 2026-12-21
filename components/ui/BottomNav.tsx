"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LineChart, Users, Wallet } from "lucide-react";

const TABS = [
  { href: "/home", label: "Home", Icon: Home },
  { href: "/market", label: "Market", Icon: LineChart },
  { href: "/community", label: "Community", Icon: Users },
  { href: "/wallet", label: "Wallet", Icon: Wallet },
];

/** The nav shows on the four tab screens only; inner screens get the full height. */
export default function BottomNav() {
  const path = usePathname() || "";
  const onTab = TABS.some(t => path === t.href);
  if (!onTab) return null;
  return (
    <nav className="c-nav" aria-label="Main">
      <ul>
        {TABS.map(({ href, label, Icon }) => {
          const active = path === href;
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined}>
                <Icon size={22} strokeWidth={active ? 2.4 : 1.8} fill={active && label === "Home" ? "currentColor" : "none"} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
