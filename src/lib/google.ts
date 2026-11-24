import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";

/** OAuth 2.0 / OpenID Connect con Google (flujo "authorization code" + PKCE). */

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function env(name: "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET") {
  const v = process.env[name];
  if (!v) throw new Error(`Falta ${name}`);
  return v;
}

/** Base pública de la app: APP_URL si existe; si no, el origen de la solicitud. */
export function appOrigin(req: Request): string {
  return (process.env.APP_URL ?? new URL(req.url).origin).replace(/\/$/, "");
}

export function redirectUri(req: Request): string {
  return `${appOrigin(req)}/api/auth/google/callback`;
}

function base64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export function randomToken(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

export function buildAuthUrl(opts: { redirectUri: string; state: string; nonce: string; challenge: string }) {
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    redirect_uri: opts.redirectUri,
    response_type: "code",
    scope: "openid email",
    state: opts.state,
    nonce: opts.nonce,
    code_challenge: opts.challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/** Canjea el código y devuelve el correo verificado del id_token. */
export async function exchangeCode(opts: {
  code: string;
  verifier: string;
  redirectUri: string;
  nonce: string;
}): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: opts.code,
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      redirect_uri: opts.redirectUri,
      grant_type: "authorization_code",
      code_verifier: opts.verifier,
    }),
  });
  if (!res.ok) throw new Error(`Google respondió ${res.status}`);
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw new Error("Google no devolvió id_token");

  const { payload } = await jwtVerify(id_token, JWKS, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: env("GOOGLE_CLIENT_ID"),
  });
  if (payload.nonce !== opts.nonce) throw new Error("nonce inválido");
  if (payload.email_verified !== true || typeof payload.email !== "string") throw new Error("Correo no verificado");
  return payload.email.toLowerCase();
}

/** AUTH_ALLOWED_EMAILS: lista separada por comas. */
export function isAllowedEmail(email: string): boolean {
  const allowed = (process.env.AUTH_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email);
}
