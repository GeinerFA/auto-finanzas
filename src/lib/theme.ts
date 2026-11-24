/** Preferencia de tema. "system" sigue al sistema operativo. Se guarda en una cookie para renderizar sin parpadeo. */
export type Theme = "system" | "light" | "dark";

export const THEME_COOKIE = "theme";
export const THEMES: Theme[] = ["system", "light", "dark"];

export const THEME_COLORS = { light: "#f6f7f9", dark: "#0b0f14" } as const;

export function parseTheme(value: string | undefined): Theme {
  return value === "light" || value === "dark" ? value : "system";
}
