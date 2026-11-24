import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { BottomNav } from "@/components/bottom-nav";
import { RegisterServiceWorker } from "@/components/pwa/register-service-worker";
import { StandaloneZoomLock } from "@/components/pwa/standalone-zoom-lock";
import { appTouchIcon } from "@/config/touch-icons";
import { SESSION_COOKIE } from "@/lib/session";
import { parseTheme, THEME_COLORS, THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return {
    title: "Auto Finanzas",
    description: "Presupuesto quincenal y cierre diario de gastos",
    applicationName: "Auto Finanzas",
    // iOS: con tema oscuro la barra es translúcida (el contenido ya respeta safe-area-inset-top);
    // con tema claro o del sistema, "default" deja que iOS use el theme-color.
    appleWebApp: {
      capable: true,
      title: "AutoFinanzas",
      statusBarStyle: theme === "dark" ? "black-translucent" : "default",
    },
    // Incrustado para que "Agregar a inicio" nunca muestre una letra en vez del ícono.
    icons: { apple: [{ url: appTouchIcon, sizes: "180x180", type: "image/png" }] },
    formatDetection: { telephone: false, address: false, email: false },
  };
}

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
        <RegisterServiceWorker />
        <StandaloneZoomLock />
      </body>
    </html>
  );
}
