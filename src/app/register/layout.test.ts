import { expect, it, vi } from "vitest";
import RegistroLayout from "./layout";
import { obtenerDestinoPostLogin } from "@/lib/seguridad/resolver-destino-post-login";
import Home from "@/app/page";

const mocks = vi.hoisted(() => ({ reservas: vi.fn(), cuenta: vi.fn(), configuracion: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (ruta: string) => { throw new Error(ruta); } }));
vi.mock("@/lib/modulos/consultas", () => ({ moduloVisible: mocks.reservas }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.cuenta } } }));
vi.mock("@/lib/obtener-config-cacheada", () => ({ obtenerConfigCacheada: mocks.configuracion }));
vi.mock("@/components/inicio/ServiciosCarousel", () => ({ ServiciosCarousel: () => null }));

it("redirige Home y Registro antes de cargar contenido público con Reservas apagado", async () => {
  mocks.reservas.mockResolvedValue(false);
  await expect(Home()).rejects.toThrow("/login");
  await expect(RegistroLayout({ children: "Registro" })).rejects.toThrow("/login");
  expect(mocks.configuracion).not.toHaveBeenCalled();
  expect(mocks.reservas).toHaveBeenCalledWith("RESERVAS_ONLINE");
});

it.each([["USER", "/dashboard"], ["ADMIN", "/admin"], ["EMPLEADO", "/admin"]])(
  "envía al rol %s a un destino privado con Reservas apagado", async (role, ruta) => {
    mocks.reservas.mockResolvedValue(false);
    mocks.cuenta.mockResolvedValue({ role, telefono: "+54 9 1100000000" });
    await expect(obtenerDestinoPostLogin("cuenta")).resolves.toBe(ruta);
  },
);

it("conserva el registro y la redirección pública cuando se habilita Reservas", async () => {
  mocks.reservas.mockResolvedValue(true);
  mocks.cuenta.mockResolvedValue({ role: "USER", telefono: "+54 9 1100000000" });
  await expect(RegistroLayout({ children: "Registro" })).resolves.toBe("Registro");
  await expect(obtenerDestinoPostLogin("cuenta")).resolves.toBe("/");
});
