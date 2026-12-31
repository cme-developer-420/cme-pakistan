import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PREVIEW_COOKIE, previewPlan } from "@/lib/auth/preview";

// /api/cron checks its own CRON_SECRET bearer token.
const PUBLIC = ["/welcome", "/login", "/signup", "/forgot-password", "/reset-password", "/auth/confirm", "/health", "/api/health", "/api/cron"];

/** Refreshes the Supabase session cookie and sends signed-out visitors to /login (the site address itself shows the public page). */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next(); // app boots without Supabase; pages show a clear error
  const path = request.nextUrl.pathname;
  // Public pages (login, signup, health, cron) need no session lookup: skip the Supabase round trip.
  // A browser in student preview that is sending something is looked up even here: an action can be posted to any address.
  const sending = request.method !== "GET" && request.method !== "HEAD" && request.cookies.has(PREVIEW_COOKIE);
  const open = PUBLIC.some((p) => path === p || path.startsWith(p + "/"));
  if (open && !sending) return NextResponse.next();

  // A reset link whose redirect address is not on Supabase's list lands on the site root with ?code=…: finish it there too.
  if (path === "/" && request.nextUrl.searchParams.has("code")) {
    const to = request.nextUrl.clone(); to.pathname = "/auth/confirm";
    return NextResponse.redirect(to);
  }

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
  // Checks the signed token here (and renews it when it has run out). Every page and action asks the auth server itself.
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) {
    if (open) return NextResponse.next();
    const to = request.nextUrl.clone();
    to.pathname = path === "/" ? "/welcome" : "/login";
    to.search = "";
    return NextResponse.redirect(to);
  }
  // Student preview is read-only: whatever would send something (every form, action and saving route) stops here.
  if (sending && previewPlan(request.cookies.get(PREVIEW_COOKIE)?.value, data.claims.sub))
    return new NextResponse("Preview is read-only. Exit the preview to make changes.", { status: 403 });
  // The team area does not reveal itself: to everyone else it is the same missing page as any wrong address.
  // Every page, action and route behind it still checks role and MFA itself (lib/auth/admin.ts).
  if (path === "/admin" || path.startsWith("/admin/")) {
    const { data: me } = await supabase.from("profiles").select("role").eq("id", data.claims.sub).maybeSingle();
    if (!me || me.role === "student") return NextResponse.rewrite(new URL("/not-here", request.url), { request, headers: response.headers });
  }
  return response;
}

export const config = {
  // Public pages are left out entirely so the static /login and /signup come straight from the edge cache
  // (the PUBLIC check above stays as a second guard).
  matcher: ["/((?!_next/static|pdfjs/|_next/image|favicon.ico|welcome$|login$|signup$|forgot-password$|reset-password$|auth/confirm$|health$|api/health$|api/cron/|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
    { source: "/:path*", has: [{ type: "cookie", key: "cme_preview" }] }], // in student preview every address is checked
};
