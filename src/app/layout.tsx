import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { BottomNav } from "@/components/bottom-nav";
import { SESSION_COOKIE } from "@/lib/session";
import { parseTheme, THEME_COLORS, THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Auto Finanzas",
  description: "Presupuesto quincenal y cierre diario de gastos",
  appleWebApp: { capable: true, title: "AutoFinanzas", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor:
      theme === "system"
        ? [
            { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
            { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
          ]
        : THEME_COLORS[theme],
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const loggedIn = jar.has(SESSION_COOKIE);
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  return (
    <html lang="es-CR" data-theme={theme === "system" ? undefined : theme}>
      <body className="min-h-dvh">
        <main
          className="mx-auto max-w-xl px-4 pt-[max(1rem,env(safe-area-inset-top))]"
          style={{ paddingBottom: loggedIn ? "calc(6rem + env(safe-area-inset-bottom))" : "2rem" }}
        >
          {children}
        </main>
        {loggedIn && <BottomNav />}
      </body>
    </html>
  );
}
