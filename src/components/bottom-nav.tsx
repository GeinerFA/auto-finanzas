"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

const items: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Inicio", icon: "home" },
  { href: "/gastos/nuevo", label: "Registrar", icon: "plus" },
  { href: "/cierre", label: "Cierre", icon: "moon" },
  { href: "/plan", label: "Plan", icon: "calendar" },
];

export function BottomNav() {
  const path = usePathname();
  if (path === "/login") return null;
  const active = items.findIndex((it) => (it.href === "/" ? path === "/" : path.startsWith(it.href)));

  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl transition-colors duration-300">
      <ul className="relative mx-auto grid max-w-xl grid-cols-4 px-2 pt-1.5">
        {/* Indicador que se desliza al ítem activo */}
        <span
          aria-hidden
          className="absolute top-1.5 h-12 rounded-2xl bg-brand/12 transition-[transform,opacity] duration-500 ease-(--ease-spring)"
          style={{
            left: "0.5rem",
            width: "calc((100% - 1rem) / 4)",
            transform: `translateX(${Math.max(active, 0) * 100}%)`,
            opacity: active < 0 ? 0 : 1,
          }}
        />
        {items.map((it, i) => {
          const on = i === active;
          return (
            <li key={it.href} className="relative">
              <Link
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={`flex h-12 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-300 active:scale-95 ${
                  on ? "font-semibold text-brand" : "text-muted hover:text-ink"
                }`}
              >
                <span className={`transition-transform duration-300 ease-(--ease-spring) ${on ? "-translate-y-0.5 scale-110" : ""}`}>
                  <Icon name={it.icon} className="size-6" strokeWidth={on ? 2.2 : 1.8} />
                </span>
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
