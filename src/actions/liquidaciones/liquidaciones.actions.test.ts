import { expect, it, vi } from "vitest";
import { guardarLiquidacion } from "./liquidaciones.actions";

const dobles = vi.hoisted(() => ({
  consulta: vi.fn(),
  crearPago: vi.fn(),
  actualizarLiquidacion: vi.fn(),
  registrarEvento: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/seguridad/requerir-admin", () => ({ requerirAdmin: async () => ({ user: { id: "admin" } }) }));
vi.mock("@/lib/finanzas/integraciones", () => ({ registrarEventoFinanciero: dobles.registrarEvento }));
vi.mock("@/lib/prisma", () => {
  const tx = {
    $queryRaw: dobles.consulta,
    liquidacion_empleado: {
      findUniqueOrThrow: async () => ({ id: "liquidacion", empleadoId: "empleado", estado: "PENDIENTE",
        total: BigInt(6000000), pagado: BigInt(0), aplicado: BigInt(0) }),
      update: dobles.actualizarLiquidacion,
    },
    medio_financiero: { findFirst: async () => ({ id: "efectivo" }) },
    pago_empleado: { create: dobles.crearPago },
  };
  return { prisma: { $transaction: (operacion: (transaccion: typeof tx) => unknown) => operacion(tx) } };
});

it("bloquea la caja antes de la liquidación para registrar un pago", async () => {
  const caja = { id: "caja", saldoInicial: BigInt(0) };
  dobles.consulta.mockResolvedValueOnce([caja]).mockResolvedValueOnce([{ id: "liquidacion" }]);
  dobles.crearPago.mockResolvedValue({ id: "pago", importe: BigInt(6000000), medioId: "efectivo" });
  const formulario = new FormData();
  for (const [clave, valor] of Object.entries({
    operacion: "pagar", solicitud: "eec614d6-f1b1-4090-97ec-551a0f193100", liquidacionId: "liquidacion",
    importe: "60000", medioId: "efectivo", fecha: "2024-10-03T12:00", observaciones: "",
  })) formulario.set(clave, valor);

  await expect(guardarLiquidacion({}, formulario)).resolves.toMatchObject({ success: true });
  expect(dobles.consulta.mock.calls.map(([sql]) => sql.join("?").trim())).toEqual([
    expect.stringMatching(/FROM caja .*FOR UPDATE/),
    expect.stringMatching(/FROM liquidacion_empleado .*FOR UPDATE/),
  ]);
  expect(dobles.registrarEvento).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    importe: BigInt(6000000), integracion: "PAGOS_MOVIMIENTOS",
  }), caja);
  expect(dobles.actualizarLiquidacion).toHaveBeenCalledWith({
    where: { id: "liquidacion" }, data: { pagado: BigInt(6000000), estado: "PAGADA" },
  });
});
