"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Íconos de trazo (24×24), heredan el color del texto. */
const ICONS = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  plus: "M12 5v14M5 12h14",
  moon: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
} as const;

const items = [
  { href: "/", label: "Inicio", icon: ICONS.home },
  { href: "/gastos/nuevo", label: "Registrar", icon: ICONS.plus },
  { href: "/cierre", label: "Cierre", icon: ICONS.moon },
  { href: "/plan", label: "Plan", icon: ICONS.calendar },
];

export function BottomNav() {
  const path = usePathname();
  if (path === "/login") return null;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {items.map((it) => {
          const on = it.href === "/" ? path === "/" : path.startsWith(it.href);
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                className={`flex flex-col items-center gap-1 py-2.5 text-xs ${on ? "font-semibold text-brand" : "text-muted"}`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={on ? 2.2 : 1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d={it.icon} />
                </svg>
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
