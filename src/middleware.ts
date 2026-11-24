import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const ok = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const next = req.nextUrl.pathname + req.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  // Todo excepto login, PWA (manifiesto, sw, página offline, íconos, logo), estáticos y las API con token propio.
  matcher: [
    "/((?!login|manifest\\.webmanifest|sw\\.js|offline\\.html|icons/|icon\\.svg|favicon\\.ico|apple-touch-icon|logo\\.svg|api/auth/|api/ingest/|api/cron/|_next/static|_next/image).*)",
  ],
};
