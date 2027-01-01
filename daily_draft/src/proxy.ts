import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";

function sessionCookies(request: NextRequest) {
  return request.cookies
    .getAll()
    .filter((cookie) => cookie.name.includes("session-token"));
}

function clearSession(response: NextResponse, request: NextRequest) {
  for (const cookie of sessionCookies(request)) {
    response.cookies.set(cookie.name, "", {
      path: "/",
      maxAge: 0,
      httpOnly: true,
      sameSite: "lax",
      secure: cookie.name.startsWith("__Secure-"),
    });
  }
  return response;
}

function loginUrl(request: NextRequest, path: string) {
  const login = new URL("/login", request.url);
  login.searchParams.set("next", path);
  return login;
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const guarded =
    path.startsWith("/admin") ||
    path.startsWith("/writer") ||
    path.startsWith("/dashboard");
  const authPage = path === "/login" || path === "/register";
  const stale = sessionCookies(request);
  // Over https Auth.js names the cookie __Secure-authjs.session-token, and getToken only
  // finds it with secureCookie.
  // Browsers send __Secure- cookies only over https, so the cookie name tells us which one
  // was set.
  const secureCookie = stale.some((cookie) => cookie.name.startsWith("__Secure-"));
  const token = stale.length
    ? await getToken({ req: request, secret: process.env.AUTH_SECRET, secureCookie })
    : null;

  if (stale.length && !token) {
    const response = guarded
      ? NextResponse.redirect(loginUrl(request, path))
      : NextResponse.next();
    return clearSession(response, request);
  }

  if (!guarded && !authPage) return NextResponse.next();
  if (!token?.sub) {
    return guarded
      ? NextResponse.redirect(loginUrl(request, path))
      : NextResponse.next();
  }

  const user = await prisma.user.findUnique({
    where: { id: token.sub },
    select: { role: true, banned: true },
  });
  if (!user || user.banned) {
    const response = guarded
      ? NextResponse.redirect(loginUrl(request, path))
      : NextResponse.next();
    return clearSession(response, request);
  }
  if (authPage) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  if (path.startsWith("/admin") && user.role !== "ADMIN") {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (path.startsWith("/writer") && user.role === "USER") {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
