import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { BottomNav } from "@/components/bottom-nav";
import { SESSION_COOKIE } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "Auto Finanzas",
  description: "Presupuesto quincenal y cierre diario de gastos",
  appleWebApp: { capable: true, title: "AutoFinanzas", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f14" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const loggedIn = (await cookies()).has(SESSION_COOKIE);
  return (
    <html lang="es-CR">
      <body className="min-h-dvh">
        <main
          className="mx-auto max-w-xl px-4 pt-[max(1rem,env(safe-area-inset-top))]"
          style={{ paddingBottom: loggedIn ? "calc(5.5rem + env(safe-area-inset-bottom))" : "2rem" }}
        >
          {children}
        </main>
        {loggedIn && <BottomNav />}
      </body>
    </html>
  );
}
