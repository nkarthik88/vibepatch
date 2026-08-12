import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const NEXT_COOKIE = "vibepatch_auth_next";

function getSafeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/dashboard";
  }
  return next;
}

function getRedirectOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
  const { origin } = request.nextUrl;

  if (process.env.NODE_ENV === "development") {
    return origin;
  }

  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }

  return origin;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const nextFromQuery = searchParams.get("next");
  const nextFromCookie = request.cookies.get(NEXT_COOKIE)?.value;
  const next = getSafeNextPath(
    nextFromQuery ?? (nextFromCookie ? decodeURIComponent(nextFromCookie) : null)
  );
  const origin = getRedirectOrigin(request);

  if (!code) {
    console.error("[AUTH_CALLBACK_ERROR]: missing code query param", {
      search: request.nextUrl.search,
      supabaseCookieNames: request.cookies
        .getAll()
        .filter((cookie) => cookie.name.startsWith("sb-"))
        .map((cookie) => cookie.name),
    });
    return NextResponse.redirect(`${origin}/?error=auth`);
  }

  const redirectResponse = NextResponse.redirect(`${origin}${next}`);
  redirectResponse.cookies.delete(NEXT_COOKIE);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            redirectResponse.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("[AUTH_CALLBACK_ERROR]:", error);
    console.error("[AUTH_CALLBACK_ERROR]: exchange context", {
      codeLength: code.length,
      next,
      supabaseCookieNames: request.cookies
        .getAll()
        .filter((cookie) => cookie.name.startsWith("sb-"))
        .map((cookie) => cookie.name),
    });
    return NextResponse.redirect(`${origin}/?error=auth`);
  }

  return redirectResponse;
}
