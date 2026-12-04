import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";
import { NextResponse } from "next/server";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const userRole = req.auth?.user?.role;
  const { nextUrl } = req;

  const isAuthRoute = ["/login", "/register"].includes(nextUrl.pathname);
  // El servidor comprueba la concesión vigente antes de redirigir a plataforma.
  // Un JWT revocado debe poder llegar al formulario de ingreso.
  if (isAuthRoute && userRole === "DESARROLLADOR") return NextResponse.next();
  const isPanelRoute = nextUrl.pathname.startsWith("/admin");

  const isProtectedRoute = ["/dashboard", "/admin"].some((route) =>
    nextUrl.pathname.startsWith(route)
  );

  // 1. .redirect
  if (isAuthRoute) {
    if (isLoggedIn) {
      // Sin teléfono, el perfil está incompleto para cualquier rol: /dashboard.
      // Con teléfono, se respeta el panel según el rol del JWT.
      const tieneTelefono = Boolean(req.auth?.user?.telefono?.trim());
      const destino = !tieneTelefono
        ? "/dashboard"
        : userRole === "ADMIN" || userRole === "EMPLEADO"
          ? "/admin"
          : "/dashboard?redireccion=post-login";
      return NextResponse.redirect(new URL(destino, nextUrl));
    }
    return NextResponse.next();
  }

  // 2. Lógica del panel administrativo
  if (isPanelRoute) {
    if (!isLoggedIn) {
      const callbackUrl = nextUrl.pathname + nextUrl.search;
      return NextResponse.redirect(new URL(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`, nextUrl));
    }
    
    return NextResponse.next();
  }

  // 3. Protección de rutas generales
  if (isProtectedRoute && !isLoggedIn) {
    let callbackUrl = nextUrl.pathname;
    if (nextUrl.search) {
      callbackUrl += nextUrl.search;
    }
    return NextResponse.redirect(new URL(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`, nextUrl));
  }

  return NextResponse.next();
});

// Alcance del JWT: solo las rutas que este middleware realmente protege.
// /api/auth y el resto de rutas públicas ya no pasan por el JWT (objetivo Fase 1.5).
export const config = {
  matcher: ["/admin/:path*", "/dashboard/:path*", "/login", "/register"],
};
