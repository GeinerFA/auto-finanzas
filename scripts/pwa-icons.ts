/**
 * Íconos de la PWA a partir de la carpeta `media/` (fuente única).
 *
 *   npm run pwa:icons
 *
 * Copia cada ícono a la ruta que espera cada plataforma, valida tamaños y genera
 * `src/config/touch-icons.ts` (ícono de iOS incrustado como data: URI).
 * Después de cambiar los íconos: subir ICONS_VERSION en src/app/manifest.ts.
 */
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import sharp from "sharp";

const MEDIA = "media";
/** Color de relleno si un ícono de iOS trae transparencia (iOS la rellena con un color al azar). */
const APPLE_BACKGROUND = "#34d399";

type Target = { from: string; to: string[]; size?: number };

const targets: Target[] = [
  { from: "icon-192.png", to: ["public/icons/icon-192.png"], size: 192 },
  { from: "icon-512.png", to: ["public/icons/icon-512.png"], size: 512 },
  { from: "icon-512-maskable.png", to: ["public/icons/icon-maskable-512.png"], size: 512 },
  { from: "badge-72.png", to: ["public/icons/badge-72.png"], size: 72 },
  { from: "favicon.ico", to: ["src/app/favicon.ico"] },
  { from: "logo.svg", to: ["src/app/icon.svg", "public/logo.svg"] },
];

const APPLE = { from: "apple-touch-icon.png", size: 180 };
const APPLE_TARGETS = [
  "public/apple-touch-icon.png",
  "public/apple-touch-icon-precomposed.png",
  "public/apple-touch-icon-180x180.png",
];

async function ensureDir(file: string) {
  await mkdir(dirname(file), { recursive: true });
}

async function checkSize(file: string, size: number) {
  const { width, height } = await sharp(file).metadata();
  if (width !== size || height !== size) {
    throw new Error(`${file} mide ${width}×${height}; se esperaba ${size}×${size}`);
  }
}

for (const t of targets) {
  const src = `${MEDIA}/${t.from}`;
  if (t.size) await checkSize(src, t.size);
  for (const dest of t.to) {
    await ensureDir(dest);
    await copyFile(src, dest);
    console.log(`  ${src} → ${dest}`);
  }
}

// iOS: sin transparencia y 180×180.
const appleSrc = `${MEDIA}/${APPLE.from}`;
await checkSize(appleSrc, APPLE.size);
const apple = await sharp(appleSrc).flatten({ background: APPLE_BACKGROUND }).png({ palette: true }).toBuffer();
for (const dest of APPLE_TARGETS) {
  await ensureDir(dest);
  await writeFile(dest, apple);
  console.log(`  ${appleSrc} → ${dest}`);
}

const touchIcons = `// Generado por scripts/pwa-icons.ts a partir de media/${APPLE.from}. No editar a mano.
/** Ícono de iOS incrustado: la hoja "Agregar a inicio" a veces no descarga el enlazado y muestra una letra. */
export const appTouchIcon = "data:image/png;base64,${apple.toString("base64")}";
`;
await ensureDir("src/config/touch-icons.ts");
await writeFile("src/config/touch-icons.ts", touchIcons);
console.log("  src/config/touch-icons.ts (data: URI)");
console.log("Listo. Si cambiaron los íconos, subí ICONS_VERSION en src/app/manifest.ts.");
