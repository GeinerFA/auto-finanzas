import { NextResponse } from "next/server";
import { buildAuthUrl, pkceChallenge, randomToken, redirectUri } from "@/lib/google";
import { OAUTH_COOKIE, signOAuthState } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Inicia el login con Google. */
export async function GET(req: Request) {
  const nextParam = new URL(req.url).searchParams.get("next") ?? "/";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken();

  const res = NextResponse.redirect(
    buildAuthUrl({ redirectUri: redirectUri(req), state, nonce, challenge: await pkceChallenge(verifier) }),
  );
  res.cookies.set(OAUTH_COOKIE, await signOAuthState({ state, nonce, verifier, next }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 600,
  });
  return res;
}
