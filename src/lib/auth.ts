import "server-only";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifySession } from "./session";

export async function checkPassword(password: string): Promise<boolean> {
  const raw = process.env.AUTH_PASSWORD_HASH?.trim();
  if (!raw) throw new Error("Falta AUTH_PASSWORD_HASH");
  // Se acepta el hash bcrypt tal cual ("$2b$…") o en base64 (evita que .env expanda los "$").
  const hash = raw.startsWith("$2") ? raw : Buffer.from(raw, "base64").toString("utf8");
  return bcrypt.compare(password, hash);
}

export async function startSession(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await signSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Defensa en profundidad para Server Actions (el middleware ya protege las páginas). */
export async function requireSession(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySession(token))) redirect("/login");
}
