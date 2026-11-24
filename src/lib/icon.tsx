import { ImageResponse } from "next/og";

/** Ícono generado: "AF" blanco sobre verde azulado. `pad` deja margen para íconos maskable. */
export function renderIcon(size: number, { pad = 0, rounded = false } = {}) {
  const inner = size - pad * 2;
  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0f766e",
          borderRadius: rounded ? size * 0.22 : 0,
        }}
      >
        <div
          style={{
            width: inner,
            height: inner,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "white",
            fontSize: inner * 0.42,
            letterSpacing: -inner * 0.02,
            fontWeight: 700,
          }}
        >
          AF
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
