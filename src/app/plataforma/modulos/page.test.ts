import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ModulosPage from "./page";
import DashboardLayout from "@/app/dashboard/layout";
import { requerirSesion } from "@/lib/seguridad/requerir-sesion";
import { requerirDesarrollador } from "@/lib/seguridad/requerir-desarrollador";
import { authConfig } from "@/auth.config";
import type { Session } from "next-auth";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  usuario: vi.fn(),
  contrasenaValida: vi.fn(),
  credenciales: vi.fn(),
}));

vi.mock("next-auth", () => ({ default: () => ({ auth: mocks.auth }) }));
vi.mock("next-auth/providers/credentials", () => ({ default: mocks.credenciales }));
vi.mock("@auth/prisma-adapter", () => ({ PrismaAdapter: vi.fn() }));
vi.mock("bcryptjs", () => ({ default: { compare: mocks.contrasenaValida } }));
vi.mock("@/lib/conexion-base-datos", () => ({ obtenerAmbitoBaseDatos: async () => "ambito" }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.usuario } } }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("No encontrado"); },
  redirect: (ruta: string) => { throw new Error(ruta); },
}));

const concesion = { role: "DESARROLLADOR", versionAccesoPlataforma: "concesion-vigente" } as const;
const sesion: Session = { user: { id: "plataforma", ...concesion }, expires: "2030-01-01" };

function autorizarCredenciales() {
  const configuracion: unknown = mocks.credenciales.mock.calls[0]?.[0];
  if (!configuracion || typeof configuracion !== "object" || !("authorize" in configuracion) ||
      typeof configuracion.authorize !== "function") throw new Error("No se configuró el ingreso con credenciales");
  return Reflect.apply(configuracion.authorize, null, [{ email: "operador@example.com", password: "secreto-de-prueba" }]);
}

describe("acceso de plataforma", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    mocks.auth.mockReset();
    mocks.usuario.mockReset();
    mocks.contrasenaValida.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("usa las credenciales existentes y conserva la concesión en el JWT y la sesión", async () => {
    mocks.usuario.mockResolvedValue({ id: "plataforma", ...concesion, password: "hash", emailVerified: new Date() });
    mocks.contrasenaValida.mockResolvedValue(true);
    const usuario = await autorizarCredenciales();
    expect(usuario).toMatchObject({ id: "plataforma", ...concesion });
    const token = await authConfig.callbacks.jwt({ token: {}, user: usuario, account: null });
    expect(token).toMatchObject(concesion);
    const sesionInicial: Session = { expires: sesion.expires, user: { id: "", role: "USER" } };
    expect(authConfig.callbacks.session({ session: sesionInicial, token: token ?? {} }).user)
      .toMatchObject(concesion);

    mocks.usuario.mockResolvedValue({ id: "plataforma", ...concesion, versionAccesoPlataforma: null, password: "hash", emailVerified: new Date() });
    await expect(autorizarCredenciales()).resolves.toBeNull();
  });

  it("redirige al desarrollador a Módulos y rechaza su sesión en las operaciones comerciales", async () => {
    mocks.auth.mockResolvedValue(sesion);
    mocks.usuario.mockResolvedValue(concesion);

    await expect(requerirSesion()).resolves.toBeNull();
    await expect(DashboardLayout({ children: null })).rejects.toThrow("/plataforma/modulos");
    await expect(ModulosPage()).resolves.toMatchObject({ type: "div" });
  });

  it.each(["USER", "ADMIN", "EMPLEADO"])("conserva la sesión %s y deniega Módulos", async (role) => {
    const sesionComercial = { user: { id: "comercial", role }, expires: "2030-01-01" };
    mocks.auth.mockResolvedValue(sesionComercial);

    await expect(requerirSesion()).resolves.toEqual(sesionComercial);
    await expect(ModulosPage()).rejects.toThrow("No encontrado");
    expect(mocks.usuario).not.toHaveBeenCalled();
  });

  it("redirige una visita anónima al inicio de sesión", async () => {
    mocks.auth.mockResolvedValue(null);
    await expect(ModulosPage()).rejects.toThrow("/login");
  });

  it("rechaza el mismo JWT al revocar o volver a conceder el acceso", async () => {
    mocks.auth.mockResolvedValue(sesion);
    mocks.usuario.mockResolvedValueOnce(concesion)
      .mockResolvedValueOnce({ ...concesion, versionAccesoPlataforma: null })
      .mockResolvedValueOnce({ ...concesion, versionAccesoPlataforma: "concesion-nueva" });

    await expect(requerirDesarrollador()).resolves.toEqual(sesion);
    await expect(requerirDesarrollador()).resolves.toBeNull();
    await expect(requerirDesarrollador()).resolves.toBeNull();
  });
});
