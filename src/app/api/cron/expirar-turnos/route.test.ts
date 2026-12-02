import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const dobles = vi.hoisted(() => ({
  buscarTurnos: vi.fn(),
  actualizarTurnos: vi.fn(),
  limpiarLocks: vi.fn(),
  buscarPagos: vi.fn(),
  obtenerPago: vi.fn(),
  confirmar: vi.fn(),
  revalidar: vi.fn(),
}));

vi.mock("mercadopago", () => ({ Payment: class { search = dobles.buscarPagos; get = dobles.obtenerPago; } }));
vi.mock("@/lib/mercadopago/obtener-cliente", () => ({ obtenerClienteMP: vi.fn() }));
vi.mock("@/lib/confirmar-turno-por-pago", () => ({ confirmarTurnoPorPago: dobles.confirmar }));
vi.mock("@/lib/revalidar/revalidar-cache-turno", () => ({ revalidarCacheTurno: dobles.revalidar }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    slotLock: { deleteMany: dobles.limpiarLocks },
    turno: { findMany: dobles.buscarTurnos, updateMany: dobles.actualizarTurnos },
  },
}));

const secreto = "cron-de-prueba";
const turno = {
  id: "turno-1",
  userId: "cliente-1",
  barberoId: "barbero-1",
  horarioReservado: new Date("2099-04-01T18:00:00Z"),
  updatedAt: new Date("2026-04-01T17:00:00Z"),
  estadoPago: "PENDIENTE",
  metodoPago: "MERCADO_PAGO",
  mpPreferenceId: "preferencia-1",
  mpPaymentId: null,
};
const pago = {
  id: 123, external_reference: turno.id, status: "approved", currency_id: "ARS", transaction_amount: 200,
};

function ejecutar(secretoEnviado = secreto) {
  return GET(new NextRequest("https://local.test/api/cron/expirar-turnos", {
    headers: { authorization: `Bearer ${secretoEnviado}` },
  }));
}

describe("cron de expiración y conciliación", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CRON_SECRET", secreto);
    dobles.buscarTurnos.mockResolvedValue([turno]);
    dobles.actualizarTurnos.mockResolvedValue({ count: 0 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("mantiene el horario y acredita un pago encontrado sin webhook", async () => {
    dobles.buscarPagos.mockResolvedValue({ paging: { total: 1 }, results: [pago] });
    dobles.obtenerPago.mockResolvedValue(pago);
    dobles.confirmar.mockResolvedValue({ ok: true });
    expect((await ejecutar()).status).toBe(200);
    expect(dobles.confirmar).toHaveBeenCalledWith(expect.objectContaining({
      turnoId: turno.id, paymentId: "123", montoPago: 200,
    }));
    expect(dobles.actualizarTurnos).toHaveBeenCalledTimes(1);
    expect(dobles.actualizarTurnos.mock.calls[0]?.[0].where).toMatchObject({
      mpPreferenceId: null, mpPaymentId: null,
    });
  });

  it("retiene la reserva si Mercado Pago no respondió o si la búsqueda está incompleta", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    dobles.buscarPagos.mockRejectedValueOnce(new Error("Mercado Pago fuera de servicio"));
    dobles.buscarPagos.mockResolvedValueOnce({ paging: { total: 1 }, results: [] });
    expect((await ejecutar()).status).toBe(503);
    expect((await ejecutar()).status).toBe(503);
    expect(dobles.actualizarTurnos).toHaveBeenCalledTimes(2);
    expect(dobles.confirmar).not.toHaveBeenCalled();
  });

  it("expira solo si el turno conserva el mismo checkout después de una búsqueda sin pagos", async () => {
    dobles.buscarPagos.mockResolvedValue({ paging: { total: 0 }, results: [] });
    dobles.actualizarTurnos.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    expect((await ejecutar()).status).toBe(200);
    expect(dobles.actualizarTurnos).toHaveBeenLastCalledWith({
      where: {
        id: turno.id, estado: "PENDIENTE", estadoPago: turno.estadoPago, metodoPago: turno.metodoPago,
        updatedAt: turno.updatedAt, mpPreferenceId: turno.mpPreferenceId, mpPaymentId: null,
      },
      data: { estado: "CANCELADO", estadoPago: "RECHAZADO", claveSlot: null },
    });
    expect(dobles.revalidar).toHaveBeenCalledTimes(1);
  });

  it("exige el secreto antes de acceder a datos", async () => {
    expect((await ejecutar("otro")).status).toBe(401);
    expect(dobles.limpiarLocks).not.toHaveBeenCalled();
    expect(dobles.buscarPagos).not.toHaveBeenCalled();
  });
});
