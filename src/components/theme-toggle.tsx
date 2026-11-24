"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { THEME_COLORS, THEME_COOKIE, THEMES, type Theme } from "@/lib/theme";
import { Icon, type IconName } from "./icons";

const OPTIONS: Record<Theme, { label: string; icon: IconName }> = {
  system: { label: "Sistema", icon: "monitor" },
  light: { label: "Claro", icon: "sun" },
  dark: { label: "Oscuro", icon: "moon" },
};

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;

  // Barra de estado / pestaña del navegador
  const isDark =
    theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.setAttribute("content", isDark ? THEME_COLORS.dark : THEME_COLORS.light);
  });
}

export function ThemeToggle({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);
  const index = THEMES.indexOf(theme);

  function choose(next: Theme, e: React.MouseEvent<HTMLButtonElement>) {
    if (next === theme) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const update = () =>
      flushSync(() => {
        setTheme(next);
        applyTheme(next);
      });

    if (!document.startViewTransition || reduce) return update();

    // Revelado circular desde el botón tocado.
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(update);
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 550, easing: "cubic-bezier(0.16, 1, 0.3, 1)", pseudoElement: "::view-transition-new(root)" },
      );
    });
  }

  return (
    <div role="radiogroup" aria-label="Tema" className="relative grid grid-cols-3 rounded-full border border-line bg-card p-1">
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-full bg-brand transition-transform duration-500 ease-(--ease-spring)"
        style={{ width: "calc((100% - 0.5rem) / 3)", transform: `translateX(${index * 100}%)` }}
      />
      {THEMES.map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={t === theme}
          aria-label={OPTIONS[t].label}
          title={OPTIONS[t].label}
          onClick={(e) => choose(t, e)}
          className={`relative z-10 flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors duration-300 ${
            t === theme ? "text-brand-ink" : "text-muted hover:text-ink"
          }`}
        >
          <Icon name={OPTIONS[t].icon} className="size-4" strokeWidth={2} />
        </button>
      ))}
    </div>
  );
}
