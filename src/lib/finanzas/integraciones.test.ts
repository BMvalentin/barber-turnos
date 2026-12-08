import { beforeEach, expect, it, vi } from "vitest";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { registrarCambioCobroManual, type TurnoParaRegistroFinanciero } from "./eventos-turno";
import { registrarEventoFinanciero } from "./integraciones";

const dobles = vi.hoisted(() => ({
  consulta: vi.fn<(sql: TemplateStringsArray, ...parametros: unknown[]) => Promise<unknown>>(),
  buscarEvento: vi.fn(),
  buscarCobros: vi.fn(),
  crearEvento: vi.fn(),
  crearMovimiento: vi.fn(),
  vincularMovimiento: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    $queryRaw: dobles.consulta,
    evento_financiero: {
      findUnique: dobles.buscarEvento, findMany: dobles.buscarCobros,
      create: dobles.crearEvento, update: dobles.vincularMovimiento,
    },
    movimiento: { create: dobles.crearMovimiento },
  };
  return { prisma: { $transaction: (operacion: (transaccion: typeof tx) => unknown) => operacion(tx) } };
});

const caja = { id: "caja", saldoInicial: BigInt(0) };
const fecha = new Date("2026-12-08T15:00:00Z");

beforeEach(() => {
  vi.resetAllMocks();
  dobles.crearEvento.mockImplementation(async ({ data }: Prisma.evento_financieroCreateArgs) => ({
    fecha, movimientoId: null, anuladoEn: null, ...data,
  }));
});

it("registra el cobro mixto con un bloqueo de caja y usa los eventos recién insertados", async () => {
  const turnoPendiente: TurnoParaRegistroFinanciero = {
    id: "turno", estado: "CONFIRMADO", estadoPago: "PENDIENTE", tipoPago: null,
    precioCongelado: new Prisma.Decimal(100), seniaCongelada: new Prisma.Decimal(30),
    metodoPago: null, mpPreferenceId: null, elegibleComision: false, porcentajeAlCompletar: null,
    barberoId: "barbero", servicioId: "servicio",
  };
  dobles.buscarCobros.mockResolvedValue([]);
  dobles.crearMovimiento.mockResolvedValueOnce({ id: "efectivo" }).mockResolvedValueOnce({ id: "transferencia" });
  dobles.consulta.mockResolvedValueOnce([caja])
    .mockResolvedValueOnce([{ activa: true }]).mockResolvedValueOnce([{ esEfectivo: true }])
    .mockResolvedValueOnce([{ activa: true }]).mockResolvedValueOnce([{ esEfectivo: false }]);

  await prisma.$transaction((tx) => registrarCambioCobroManual(
    tx, turnoPendiente, { ...turnoPendiente, estadoPago: "PAGADO" }, "admin",
    { efectivo: BigInt(3000), transferencia: BigInt(7000) },
  ));

  expect(dobles.consulta.mock.calls.map(([sql]) => sql.join("?"))).toEqual([
    expect.stringContaining("FROM caja"),
    expect.stringContaining("FROM configuracion_integracion_financiera"),
    expect.stringContaining("FROM medio_financiero"),
    expect.stringContaining("FROM configuracion_integracion_financiera"),
    expect.stringContaining("FROM medio_financiero"),
  ]);
  expect(dobles.buscarCobros).toHaveBeenCalledTimes(1);
  expect(dobles.buscarEvento).not.toHaveBeenCalled();
  expect(dobles.crearMovimiento).toHaveBeenNthCalledWith(1, { data: expect.objectContaining({
    clave: "evento:manual:turno:PAGADO", cajaId: caja.id, fecha, centavos: BigInt(3000), enEfectivo: true,
  }) });
  expect(dobles.crearMovimiento).toHaveBeenNthCalledWith(2, { data: expect.objectContaining({
    clave: "evento:manual:turno:PAGADO:transferencia", cajaId: caja.id, fecha, centavos: BigInt(7000), enEfectivo: false,
  }) });
  expect(dobles.vincularMovimiento).toHaveBeenNthCalledWith(1, {
    where: { id: "manual:turno:PAGADO" }, data: { movimientoId: "efectivo", incorporadoPor: "admin" },
  });
  expect(dobles.vincularMovimiento).toHaveBeenNthCalledWith(2, {
    where: { id: "manual:turno:PAGADO:transferencia" }, data: { movimientoId: "transferencia", incorporadoPor: "admin" },
  });
});

it("mantiene pendiente una reversión cuyo ingreso original no está incorporado", async () => {
  const original = "mp:original";
  dobles.buscarEvento.mockResolvedValueOnce(null).mockResolvedValueOnce({ reversaDe: original });
  dobles.consulta.mockResolvedValueOnce([{ activa: true }])
    .mockResolvedValueOnce([{ movimientoId: null }]);

  await prisma.$transaction((tx) => registrarEventoFinanciero(tx, {
    id: "mp-reversion:original:1000", referencia: "turno", tipo: "EGRESO", reversaDe: original,
    importe: BigInt(1000), integracion: "COBROS_MOVIMIENTOS", medioId: "mercado-pago",
    categoriaId: "egreso-varios", descripcion: "Devolución", actorId: "sistema",
  }, caja));

  expect(dobles.crearEvento).toHaveBeenCalledTimes(1);
  expect(dobles.consulta.mock.lastCall).toEqual([
    expect.arrayContaining([expect.stringContaining("SELECT movimientoId FROM evento_financiero")]), original,
  ]);
  expect(dobles.crearMovimiento).not.toHaveBeenCalled();
});
