import { expect, it, vi } from "vitest";
import { registerAction } from "./registro.actions";

const mocks = vi.hoisted(() => ({ crear: vi.fn(), modulo: vi.fn() }));
vi.mock("bcryptjs", () => ({ default: { hash: async () => "hash-de-prueba" } }));
vi.mock("@/lib/seguridad/obtener-ip", () => ({ obtenerIp: async () => "127.0.0.1" }));
vi.mock("@/lib/legal/intencion-cookies", () => ({ leerIntencionConsentimiento: async () => ({ aceptadas: [] }) }));
vi.mock("@/lib/email-verificacion", () => ({ sendVerificacionEmail: vi.fn() }));
vi.mock("@/lib/modulos/consultas", () => ({ requerirModulo: mocks.modulo, ModuloNoDisponibleError: Error }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  user: { findUnique: async () => null },
  $transaction: (fn: (tx: unknown) => unknown) => fn({ user: { create: mocks.crear } }),
} }));

it("bloquea el registro por acción directa antes de crear la cuenta si Reservas está apagado", async () => {
  mocks.modulo.mockRejectedValue(new Error("Deshabilitado"));
  const datos = new FormData();
  datos.set("name", "Cliente Prueba");
  datos.set("email", "cliente@example.com");
  datos.set("password", "Clavedeprueba23!");
  datos.set("confirmPassword", "Clavedeprueba23!");
  await expect(registerAction({}, datos)).resolves.toMatchObject({ error: "El registro público está deshabilitado." });
  expect(mocks.modulo).toHaveBeenCalledWith("RESERVAS_ONLINE", expect.any(Object));
  expect(mocks.crear).not.toHaveBeenCalled();
});
