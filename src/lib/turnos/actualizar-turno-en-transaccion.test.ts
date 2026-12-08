import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUniqueTx: vi.fn(),
  updateMany: vi.fn(),
  update: vi.fn(),
  transaction: vi.fn(),
  validarReserva: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/lib/turnos/validar-reserva-en-transaccion", () => ({
  validarReservaEnTransaccion: mocks.validarReserva,
}));
vi.mock("@/lib/turnos/ejecutar-con-bloque-reserva", () => ({
  ejecutarConBloqueReserva: async (_tx: unknown, _barberoId: string, callback: () => Promise<unknown>) => callback(),
}));

import { actualizarTurnoEnTransaccion } from "./actualizar-turno-en-transaccion";

const turnoAnterior = {
  id: "turno-1",
  userId: "cliente-1",
  servicioId: "servicio-1",
  barberoId: "barbero-1",
  horarioReservado: new Date("2026-12-10T15:00:00.000Z"),
  estado: "PENDIENTE",
  estadoPago: "PENDIENTE",
  precioCongelado: 1000,
  seniaCongelada: 200,
  user: {},
  barbero: {},
  servicio: {},
};

const parametros = {
  id: "turno-1",
  servicioId: "servicio-1",
  barberoIdPrevio: "barbero-1",
  barberoId: "barbero-1",
  horario: turnoAnterior.horarioReservado,
  estadoPagoPrevio: "PENDIENTE",
  idUsuarioActual: "admin-1",
} as const;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation((callback) => callback({
    $queryRaw: async () => [],
    turno: {
      findUnique: mocks.findUniqueTx,
      updateMany: mocks.updateMany,
      update: mocks.update,
    },
  }));
});

describe("actualizarTurnoEnTransaccion al cancelar", () => {
  it("usa una actualización condicional para que una carrera solo gane una vez", async () => {
    const turnoCancelado = { ...turnoAnterior, estado: "CANCELADO", estadoPago: "RECHAZADO" };
    mocks.findUniqueTx.mockResolvedValueOnce(turnoAnterior).mockResolvedValueOnce(turnoCancelado);
    mocks.updateMany.mockResolvedValue({ count: 1 });
    const resultado = await actualizarTurnoEnTransaccion({
      ...parametros,
      estado: "CANCELADO",
      estadoPago: "RECHAZADO",
    });

    expect(resultado.ok).toBe(true);
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "turno-1", estado: "PENDIENTE" },
    }));
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rechaza la segunda transición concurrente sin volver a escribir el estado", async () => {
    mocks.findUniqueTx.mockResolvedValueOnce(turnoAnterior);
    mocks.updateMany.mockResolvedValue({ count: 0 });
    const resultado = await actualizarTurnoEnTransaccion({
      ...parametros,
      estado: "CANCELADO",
      estadoPago: "RECHAZADO",
    });

    expect(resultado).toEqual({
      ok: false,
      error: "El turno ya fue cancelado o dejó de estar disponible",
    });
    expect(mocks.updateMany).toHaveBeenCalledTimes(1);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe("actualizarTurnoEnTransaccion al editar", () => {
  const turnoConSlot = { ...turnoAnterior, claveSlot: `barbero-1|${turnoAnterior.horarioReservado.toISOString()}` };

  it("reutiliza la reserva existente y lee sus relaciones solo para devolver el resultado", async () => {
    mocks.findUniqueTx.mockResolvedValue(turnoConSlot);
    mocks.update.mockResolvedValue(turnoConSlot);

    await expect(actualizarTurnoEnTransaccion({
      ...parametros, estado: "PENDIENTE", estadoPago: "PENDIENTE",
    })).resolves.toMatchObject({ ok: true });
    expect(mocks.findUniqueTx.mock.calls).toEqual([[{ where: { id: "turno-1" } }]]);
    expect(mocks.validarReserva).not.toHaveBeenCalled();
  });

  it("valida la disponibilidad si se solicita un horario nuevo", async () => {
    const horario = new Date("2026-12-10T16:00:00.000Z");
    mocks.findUniqueTx.mockResolvedValue(turnoConSlot);
    mocks.validarReserva.mockRejectedValue(new Error("TURNO_OCUPADO"));

    await expect(actualizarTurnoEnTransaccion({
      ...parametros, horario, estado: "PENDIENTE", estadoPago: "PENDIENTE",
    })).resolves.toMatchObject({ ok: false });
    expect(mocks.validarReserva).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ inicio: horario }));
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("frena la escritura si otro operador ya reasignó el turno", async () => {
    mocks.findUniqueTx.mockResolvedValue({ ...turnoConSlot, barberoId: "otro" });

    await expect(actualizarTurnoEnTransaccion({
      ...parametros, estado: "PENDIENTE", estadoPago: "PENDIENTE",
    })).resolves.toMatchObject({ ok: false, error: expect.stringContaining("cambió de barbero") });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
