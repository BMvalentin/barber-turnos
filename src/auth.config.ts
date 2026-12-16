import { AuthError, JWTSessionError } from "@auth/core/errors";
import type { NextAuthConfig, Session } from "next-auth";
import type { JWT } from "next-auth/jwt";
import { obtenerAmbitoBaseDatos } from "@/lib/conexion-base-datos";
import { esRolComercial } from "@/types/usuario";

export const authConfig = {
  session: { strategy: "jwt" },
  providers: [],
  logger: {
    error(error) {
      // Auth.js rechaza el token malformado y vence la cookie al responder a /api/auth/session.
      if (error instanceof JWTSessionError && error.cause?.err?.name === "JWEInvalid") return;
      console.error("Error de autenticación", error instanceof AuthError ? error.type : error.name);
    },
  },
  callbacks: {
    async jwt({ token, user, trigger }) {
      const ambito = await obtenerAmbitoBaseDatos();
      if (!ambito) return null;

      if (user) {
        token.ambitoBaseDatos = ambito;
        token.id = user.id;
        token.role = user.role;
        token.telefono = user.telefono;
        token.image = user.image;
      }
      if (token.ambitoBaseDatos !== ambito || !esRolComercial(token.role)) return null;

      // El payload de useSession().update() viene del cliente: se recargan los
      // datos del perfil desde la BD en lugar de incorporarlos al JWT.
      if (
        typeof token.id === "string" &&
        (trigger === "update" || token.telefono === undefined) &&
        process.env.NEXT_RUNTIME !== "edge"
      ) {
        try {
          const { prisma } = await import("@/lib/prisma");
          const usuario = await prisma.user.findUnique({
            where: { id: token.id },
            select: { name: true, telefono: true },
          });
          if (trigger === "update") token.name = usuario?.name ?? null;
          token.telefono = usuario?.telefono ?? null;
        } catch (error) {
          console.error("No se pudo hidratar el teléfono del token:", error);
        }
      }
      return token;
    },
    session({ session, token }: { session: Session; token: JWT }) {
      // Los renders de servidor no renuevan la cookie aunque Auth.js calcule otro `expires`.
      if (typeof token.exp === "number") session.venceEn = token.exp * 1000;

      if (session.user){
        session.user.id = typeof token.id === "string" ? token.id : "";
        session.user.role = esRolComercial(token.role) ? token.role : "USER";
        session.user.telefono = typeof token.telefono === "string" ? token.telefono : null;
        session.user.image = typeof token.image === "string" ? token.image : null;
      } 

      return session;
    },
  },
} satisfies NextAuthConfig;
