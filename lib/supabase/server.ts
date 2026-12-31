import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireEnv } from "@/lib/env";
import { PREVIEW_COOKIE, previewPlan } from "@/lib/auth/preview";

/** Session-bound client (anon key + user cookies). Subject to RLS. */
export async function createClient() {
  const store = await cookies(), preview = previewPlan(store.get(PREVIEW_COOKIE)?.value);
  return createServerClient(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    {
      ...(preview && { global: { headers: { "x-cme-preview": preview } } }), // the database honours it for a superadmin only (0027)
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            /* called from a Server Component: the proxy refreshes the session instead */
          }
        },
      },
    },
  );
}
