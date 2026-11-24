"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Bloquea el zoom solo cuando la app corre instalada. En el navegador normal
 * no hace nada: el zoom se mantiene por accesibilidad.
 */
export function StandaloneZoomLock() {
  const pathname = usePathname();

  // 1. Viewport sin zoom. Se reaplica al cambiar de ruta por si Next reescribe la etiqueta.
  useEffect(() => {
    if (!isStandalone()) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!meta) return;
    const parts = meta.content
      .split(",")
      .map((p) => p.trim())
      .filter((p) => p && !/^(maximum-scale|user-scalable)=/.test(p));
    meta.content = [...parts, "maximum-scale=1", "user-scalable=no"].join(", ");
  }, [pathname]);

  // 2. Sin zoom por doble toque. 3. Sin pellizco (Safari ignora el viewport para esto).
  useEffect(() => {
    if (!isStandalone()) return;
    document.documentElement.style.touchAction = "manipulation";
    const prevent = (e: Event) => e.preventDefault();
    const pinch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    document.addEventListener("gesturestart", prevent);
    document.addEventListener("gesturechange", prevent);
    document.addEventListener("touchmove", pinch, { passive: false });
    return () => {
      document.removeEventListener("gesturestart", prevent);
      document.removeEventListener("gesturechange", prevent);
      document.removeEventListener("touchmove", pinch);
    };
  }, []);

  return null;
}
