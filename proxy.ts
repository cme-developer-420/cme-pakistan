import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// /api/cron checks its own CRON_SECRET bearer token.
const PUBLIC = ["/login", "/signup", "/health", "/api/health", "/api/cron"];

/** Refreshes the Supabase session cookie and sends signed-out visitors to /login. */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next(); // app boots without Supabase; pages show a clear error
  const path = request.nextUrl.pathname;
  // Public pages (login, signup, health, cron) need no session lookup: skip the Supabase round trip.
  if (PUBLIC.some((p) => path === p || path.startsWith(p + "/"))) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    const to = request.nextUrl.clone();
    to.pathname = "/login";
    to.search = "";
    return NextResponse.redirect(to);
  }
  return response;
}

export const config = {
  // Public pages are left out entirely so the static /login and /signup come straight from the edge cache
  // (the PUBLIC check above stays as a second guard).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|login$|signup$|health$|api/health$|api/cron/|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
