import { beforeEach, expect, it, vi } from "vitest";
import { construirAceptacionesVigentes } from "@/lib/legal/consentimiento";
import { registerAction } from "./registro.actions";

const mocks = vi.hoisted(() => ({ crear: vi.fn(), consentimiento: vi.fn(), registrarConsentimientos: vi.fn() }));
vi.mock("bcryptjs", () => ({ default: { hash: async () => "hash-de-prueba" } }));
vi.mock("@/lib/seguridad/obtener-ip", () => ({ obtenerIp: async () => "127.0.0.1" }));
vi.mock("@/lib/legal/intencion-cookies", () => ({ leerIntencionConsentimiento: mocks.consentimiento }));
vi.mock("@/lib/obtener-url-app", () => ({ obtenerUrlApp: () => "https://barberia.example" }));
vi.mock("@/lib/crear-token-verificacion", () => ({ crearTokenVerificacion: async () => null }));
vi.mock("@/lib/email-verificacion", () => ({ sendVerificacionEmail: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  user: { findUnique: async () => null },
  $transaction: (fn: (tx: unknown) => unknown) => fn({
    user: { create: mocks.crear },
    consentimiento_legal: { createMany: mocks.registrarConsentimientos },
  }),
} }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.crear.mockResolvedValue({ id: "cliente" });
});

function formularioRegistro() {
  const datos = new FormData();
  datos.set("name", "Cliente Prueba");
  datos.set("email", "cliente@example.com");
  datos.set("password", "Clavedeprueba23!");
  datos.set("confirmPassword", "Clavedeprueba23!");
  return datos;
}

it("rechaza el registro directo cuando falta el consentimiento", async () => {
  mocks.consentimiento.mockResolvedValue(null);
  await expect(registerAction({}, formularioRegistro())).resolves.toMatchObject({ error: expect.stringContaining("Términos y Condiciones") });
  expect(mocks.crear).not.toHaveBeenCalled();
});

it("crea una cuenta pública con rol USER y registra el consentimiento en la misma transacción", async () => {
  const aceptadas = construirAceptacionesVigentes();
  mocks.consentimiento.mockResolvedValue({ aceptadas });
  const datos = formularioRegistro();
  datos.set("role", "ADMIN");

  await expect(registerAction({}, datos)).resolves.toMatchObject({ success: true, email: "cliente@example.com" });
  expect(mocks.crear).toHaveBeenCalledWith({ data: {
    name: "Cliente Prueba", email: "cliente@example.com", password: "hash-de-prueba", role: "USER",
  } });
  expect(mocks.registrarConsentimientos).toHaveBeenCalledWith({
    data: aceptadas.map(({ documento, version }) => ({ userId: "cliente", documento, version, metodo: "credentials" })),
  });
});
