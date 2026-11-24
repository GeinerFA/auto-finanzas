import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { appOrigin, exchangeCode, isAllowedEmail, redirectUri } from "@/lib/google";
import { OAUTH_COOKIE, SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifyOAuthState } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Google redirige aquí con ?code&state. */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const origin = appOrigin(req);
  const fail = (error: string) => {
    const res = NextResponse.redirect(`${origin}/login?error=${error}`);
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
    return res;
  };

  if (params.get("error")) return fail("cancelado");

  const saved = await verifyOAuthState((await cookies()).get(OAUTH_COOKIE)?.value);
  const code = params.get("code");
  if (!saved || !code || params.get("state") !== saved.state) return fail("sesion");

  let email: string;
  try {
    email = await exchangeCode({ code, verifier: saved.verifier, nonce: saved.nonce, redirectUri: redirectUri(req) });
  } catch (err) {
    console.error("Google OAuth", err);
    return fail("google");
  }
  if (!isAllowedEmail(email)) return fail("no-autorizado");

  const res = NextResponse.redirect(`${origin}${saved.next}`);
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
  res.cookies.set(SESSION_COOKIE, await signSession(email), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
