import type { DefaultSession } from "next-auth";
import type { RolUsuario } from "@/types/usuario";

declare module "next-auth" {
  interface Session {
    venceEn?: number;
    user: {
      id: string;
      role: RolUsuario;
      versionAccesoPlataforma?: string;
      telefono?: string | null;
      image?: string | null; 
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    role?: RolUsuario;
    versionAccesoPlataforma?: string | null;
    telefono?: string | null;
    image?: string | null; 
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: RolUsuario;
    versionAccesoPlataforma?: string | null;
  }
}
