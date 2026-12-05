import type { NextAuthConfig } from "next-auth";
import type { CredentialsConfig } from "next-auth/providers/credentials";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearTokenRestablecimiento } from "@/lib/crear-token-restablecimiento";
import { obtenerDestinoPostLogin, redirigirSesionIniciada } from "@/lib/seguridad/resolver-destino-post-login";
import { restablecerPasswordConToken } from "@/lib/validar-token-restablecimiento";
import "./auth";

const mocks = vi.hoisted(() => ({
  configurar: vi.fn<(configuracion: NextAuthConfig) => void>(),
  credenciales: vi.fn<(configuracion: CredentialsConfig) => void>(),
  usuario: vi.fn(),
  cuenta: vi.fn(),
  comparar: vi.fn(),
  consentimiento: vi.fn(),
  sesion: vi.fn(),
  redirect: vi.fn(),
  consultaBloqueada: vi.fn(),
  token: vi.fn(),
  crearToken: vi.fn(),
  borrarToken: vi.fn(),
  actualizarUsuario: vi.fn(),
}));

vi.mock("next-auth", () => ({
  default: (configuracion: NextAuthConfig) => {
    mocks.configurar(configuracion);
    return { auth: mocks.sesion };
  },
}));
vi.mock("next-auth/providers/credentials", () => ({ default: mocks.credenciales }));
vi.mock("@auth/prisma-adapter", () => ({ PrismaAdapter: () => ({}) }));
vi.mock("@/lib/conexion-base-datos", () => ({ obtenerAmbitoBaseDatos: async () => "ambito-local" }));
vi.mock("@/lib/prisma", () => {
  const tx = {
    $queryRaw: mocks.consultaBloqueada,
    user: { findUnique: mocks.usuario, update: mocks.actualizarUsuario },
    account: { findUnique: mocks.cuenta },
    verificacion_usuario: { findUnique: mocks.token, create: mocks.crearToken, deleteMany: mocks.borrarToken },
  };
  return { prisma: { ...tx, $transaction: (mutar: (transaccion: typeof tx) => unknown) => mutar(tx) } };
});
vi.mock("bcryptjs", () => ({ default: { compare: mocks.comparar } }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/legal/intencion-cookies", () => ({ leerIntencionConsentimiento: mocks.consentimiento }));
vi.mock("@/lib/legal/registrar-consentimiento", () => ({ registrarConsentimientosEnTransaccion: vi.fn() }));
vi.mock("@/lib/turnos/vincular-turnos-invitado", () => ({ vincularTurnosInvitadoDesdeGoogle: vi.fn() }));

const { callbacks } = mocks.configurar.mock.calls[0][0];
const { authorize } = mocks.credenciales.mock.calls[0][0];
const validarJwt = callbacks?.jwt;
if (!validarJwt) throw new Error("No se configuró la validación de sesiones");
const email = "cuenta@example.com";
const cuenta = { id: "cuenta", email, password: "hash", emailVerified: new Date(), telefono: null };
const datosIngreso = { email, password: "contrasena-de-prueba" };
const solicitud = new Request("https://test.example.com/login");
const ingresoGoogle = {
  user: { id: cuenta.id, email },
  account: { providerAccountId: "cuenta-google", provider: "google", type: "oidc" as const },
};

describe("acceso después del retiro de las cuentas de plataforma", () => {
  beforeEach(() => {
    mocks.usuario.mockReset();
    mocks.cuenta.mockReset();
    mocks.consentimiento.mockReset().mockResolvedValue(null);
    mocks.comparar.mockReset().mockResolvedValue(true);
    mocks.sesion.mockReset();
    mocks.redirect.mockReset().mockImplementation((ruta: string) => { throw new Error(ruta); });
    mocks.token.mockReset();
    mocks.crearToken.mockReset();
    mocks.borrarToken.mockReset();
    mocks.actualizarUsuario.mockReset();
  });

  it.each(["USER", "ADMIN", "EMPLEADO"])("permite ingresar con las credenciales de %s", async (role) => {
    mocks.usuario.mockResolvedValue({ ...cuenta, role });
    await expect(authorize(datosIngreso, solicitud)).resolves.toMatchObject({ id: cuenta.id, role });
  });

  it.each(["DESARROLLADOR", "CUENTA_RETIRADA"])("bloquea la cuenta %s con credenciales correctas y con Google", async (role) => {
    mocks.usuario.mockResolvedValue({ ...cuenta, role });
    await expect(authorize(datosIngreso, solicitud)).resolves.toBeNull();
    expect(mocks.comparar).not.toHaveBeenCalled();
    await expect(callbacks?.signIn?.(ingresoGoogle)).resolves.toBe(false);

    // Una cuenta de Google ya vinculada se bloquea incluso sin coincidir el correo.
    mocks.usuario.mockResolvedValue(null);
    mocks.cuenta.mockResolvedValue({ user: { role } });
    await expect(callbacks?.signIn?.(ingresoGoogle)).resolves.toBe(false);
  });

  it.each(["DESARROLLADOR", "CUENTA_RETIRADA"])("deniega JWT previos que contienen el rol %s", async (role) => {
    const token = { id: cuenta.id, role, ambitoBaseDatos: "ambito-local", telefono: null };
    await expect(Reflect.apply(validarJwt, null, [{ token, account: null }])).resolves.toBeNull();
    expect(mocks.usuario).not.toHaveBeenCalled();
  });

  it("deniega un JWT comercial si la cuenta guardada fue retirada y conserva la sesión tras un cambio comercial", async () => {
    const token = { id: cuenta.id, role: "ADMIN", ambitoBaseDatos: "ambito-local", telefono: null };
    mocks.usuario.mockResolvedValueOnce({ role: "CUENTA_RETIRADA" }).mockResolvedValueOnce({ role: "EMPLEADO" });
    await expect(Reflect.apply(validarJwt, null, [{ token, account: null }])).resolves.toBeNull();
    await expect(Reflect.apply(validarJwt, null, [{ token, account: null }])).resolves.toMatchObject({ role: "EMPLEADO" });
  });

  it("mantiene el consentimiento previo obligatorio para una cuenta nueva de Google", async () => {
    await expect(callbacks?.signIn?.(ingresoGoogle)).resolves.toBe("/register?consentimiento=requerido");
    mocks.consentimiento.mockResolvedValue({ aceptadas: [] });
    await expect(callbacks?.signIn?.(ingresoGoogle)).resolves.toBe(true);
  });

  it("permite usar el formulario cuando se rechaza la sesión y redirige cuando sigue vigente", async () => {
    mocks.sesion.mockResolvedValueOnce(null).mockResolvedValueOnce({ user: { id: cuenta.id, role: "ADMIN", telefono: "12345678" } });
    await expect(redirigirSesionIniciada()).resolves.toBeUndefined();
    expect(mocks.redirect).not.toHaveBeenCalled();
    await expect(redirigirSesionIniciada()).rejects.toThrow("/admin");
  });

  it("devuelve la portada pública a un cliente y ningún destino a una cuenta retirada", async () => {
    mocks.usuario.mockResolvedValueOnce({ role: "USER", telefono: "12345678" }).mockResolvedValueOnce({ role: "CUENTA_RETIRADA", telefono: "12345678" });
    await expect(obtenerDestinoPostLogin(cuenta.id)).resolves.toBe("/");
    await expect(obtenerDestinoPostLogin(cuenta.id)).resolves.toBeNull();
  });

  it("impide solicitar o consumir un token de recuperación para una cuenta retirada", async () => {
    mocks.usuario.mockResolvedValue({ ...cuenta, role: "CUENTA_RETIRADA" });
    mocks.token.mockResolvedValue({ id: "token-previo", userId: cuenta.id, identifier: `restablecer-password:${email}` });

    await expect(crearTokenRestablecimiento(cuenta.id)).resolves.toBeNull();
    await expect(restablecerPasswordConToken("token-previo", "hash-nuevo")).resolves.toBe(false);
    expect(mocks.crearToken).not.toHaveBeenCalled();
    expect(mocks.borrarToken).not.toHaveBeenCalled();
    expect(mocks.actualizarUsuario).not.toHaveBeenCalled();
  });
});
