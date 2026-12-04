import { expect, it, vi } from "vitest";
import { autorizarCanalReserva, idBloqueoReserva } from "./canal-reserva";

const mocks = vi.hoisted(() => ({ panel: vi.fn(), sesion: vi.fn() }));
vi.mock("@/lib/seguridad/requerir-admin", () => ({ requerirPanel: mocks.panel }));
vi.mock("@/lib/seguridad/requerir-sesion", () => ({ requerirSesion: mocks.sesion }));

it("comprueba en servidor que un empleado solo use el canal manual en su propia agenda", async () => {
  mocks.panel.mockResolvedValue({ rol: "EMPLEADO", barberoId: "propio", session: { user: { id: "cuenta" } } });
  await expect(autorizarCanalReserva(true, "otro")).resolves.toBeNull();
  await expect(autorizarCanalReserva(true, "propio")).resolves.toMatchObject({ modulo: "AGENDA_INTERNA" });
});

it("impide renovar un bloqueo público como si fuera manual", () => {
  expect(idBloqueoReserva("sesion-de-prueba", false)).toBe("sesion-de-prueba");
  expect(idBloqueoReserva("sesion-de-prueba", true)).toBe("manual:sesion-de-prueba");
  expect(idBloqueoReserva("manual:sesion-de-prueba", false)).toBeNull();
});
