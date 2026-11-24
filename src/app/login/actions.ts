"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { checkPassword, endSession, startSession } from "@/lib/auth";

const schema = z.object({
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

export type LoginState = { error?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Ingresá la contraseña" };

  // Pequeña pausa fija para encarecer fuerza bruta.
  await new Promise((r) => setTimeout(r, 400));
  if (!(await checkPassword(parsed.data.password))) return { error: "Contraseña incorrecta" };

  await startSession();
  const next = parsed.data.next;
  redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}
