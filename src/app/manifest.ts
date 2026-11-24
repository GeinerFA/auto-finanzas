import type { MetadataRoute } from "next";

/** Subir al regenerar los íconos (npm run pwa:icons): los navegadores los cachean mucho. */
const ICONS_VERSION = 1;
const v = `?v=${ICONS_VERSION}`;

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", // identifica la app instalada: no cambiarlo después de publicar
    name: "Auto Finanzas",
    short_name: "AutoFinanzas", // ≤ 12 caracteres: texto bajo el ícono
    description: "Presupuesto quincenal y cierre diario de gastos",
    lang: "es-CR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0f14", // splash de Android
    theme_color: "#0b0f14",
    categories: ["finance", "productivity"],
    icons: [
      { src: `/icons/icon-192.png${v}`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `/icons/icon-512.png${v}`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `/icons/icon-maskable-512.png${v}`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Registrar gasto", url: "/gastos/nuevo", icons: [{ src: `/icons/icon-192.png${v}`, sizes: "192x192" }] },
      { name: "Cierre del día", url: "/cierre", icons: [{ src: `/icons/icon-192.png${v}`, sizes: "192x192" }] },
    ],
  };
}
