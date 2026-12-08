import { beforeEach, describe, expect, it, vi } from "vitest";
import { obtenerTurnosDelMes } from "@/actions/turnos/listar.actions";

const { findMany, buscarCobros, buscarMovimientos, requerirPanel } = vi.hoisted(() => ({
  findMany: vi.fn(),
  buscarCobros: vi.fn(),
  buscarMovimientos: vi.fn(),
  requerirPanel: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: {
  turno: { findMany },
  evento_financiero: { findMany: buscarCobros },
  movimiento: { findMany: buscarMovimientos },
} }));
vi.mock("@/lib/seguridad/requerir-admin", () => ({ requerirPanel }));
vi.mock("@/lib/seguridad/requerir-sesion", () => ({ requerirSesion: vi.fn() }));

describe("obtenerTurnosDelMes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    findMany.mockResolvedValue([]);
    buscarCobros.mockResolvedValue([]);
    buscarMovimientos.mockResolvedValue([]);
  });

  it("limita el listado del administrador al mes civil de la barbería, sin truncarlo", async () => {
    requerirPanel.mockResolvedValue({ rol: "ADMIN", barberoId: "administrador" });

    await expect(obtenerTurnosDelMes("2028-02")).resolves.toEqual({ success: true, data: [] });
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        horarioReservado: {
          gte: new Date("2028-02-01T03:00:00Z"),
          lt: new Date("2028-03-01T03:00:00Z"),
        },
      },
      select: expect.any(Object),
      orderBy: [{ horarioReservado: "desc" }, { id: "desc" }],
    });
  });

  it("restringe al empleado a su propia agenda y admite el cambio de año", async () => {
    requerirPanel.mockResolvedValue({ rol: "EMPLEADO", barberoId: "empleado" });

    await obtenerTurnosDelMes("2026-12");
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        barberoId: "empleado",
        horarioReservado: {
          gte: new Date("2026-12-01T03:00:00Z"),
          lt: new Date("2027-01-01T03:00:00Z"),
        },
      },
    }));
  });

  it("devuelve los medios acreditados de los turnos del barbero, incluido el efectivo conciliado", async () => {
    requerirPanel.mockResolvedValue({ rol: "EMPLEADO", barberoId: "empleado" });
    findMany.mockResolvedValue([
      { id: "mixto", estadoPago: "PAGADO" },
      { id: "transferencia", estadoPago: "SEÑADO" },
      { id: "manual", estadoPago: "PAGADO", metodoPago: "MERCADO_PAGO" },
      { id: "anterior", estadoPago: "SEÑADO", metodoPago: "MERCADO_PAGO" },
      { id: "pendiente", estadoPago: "EN_ACREDITACION" },
    ].map((turno) => ({ ...turno, precioCongelado: 10000, seniaCongelada: 2000 })));
    buscarCobros.mockResolvedValue([
      { referencia: "mixto", medioId: "mercado-pago", movimientoId: null },
      { referencia: "mixto", medioId: "otro", movimientoId: "movimiento-efectivo" },
      { referencia: "transferencia", medioId: "transferencia", movimientoId: null },
      { referencia: "manual", medioId: "otro", movimientoId: null },
    ]);
    buscarMovimientos.mockResolvedValue([
      { id: "movimiento-efectivo", medioId: "caja-efectivo", enEfectivo: true },
    ]);

    await expect(obtenerTurnosDelMes("2026-12")).resolves.toMatchObject({
      success: true,
      data: [
        { id: "mixto", mediosCobro: ["MERCADO_PAGO", "EFECTIVO"] },
        { id: "transferencia", mediosCobro: ["TRANSFERENCIA"] },
        { id: "manual", mediosCobro: [] },
        { id: "anterior", mediosCobro: undefined, metodoPago: "MERCADO_PAGO" },
        { id: "pendiente", mediosCobro: undefined },
      ],
    });
    expect(buscarCobros).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        referencia: { in: ["mixto", "transferencia", "manual", "anterior"] },
        integracion: "COBROS_MOVIMIENTOS",
        tipo: "INGRESO",
        anuladoEn: null,
      },
    }));
    expect(buscarMovimientos).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ["movimiento-efectivo"] }, origen: "TURNO", anuladoEn: null },
    }));
  });

  it.each([null, { rol: "EMPLEADO", barberoId: null }])("rechaza el acceso sin un alcance autorizado", async (contexto) => {
    requerirPanel.mockResolvedValue(contexto);

    await expect(obtenerTurnosDelMes("2026-12")).resolves.toEqual({ success: false, error: "No autorizado" });
    expect(findMany).not.toHaveBeenCalled();
    expect(buscarCobros).not.toHaveBeenCalled();
    expect(buscarMovimientos).not.toHaveBeenCalled();
  });

  it.each(["2026-13", "2026-2", "2026-02\n"])("rechaza el mes inválido %j antes de consultar la base", async (mes) => {
    await expect(obtenerTurnosDelMes(mes)).resolves.toEqual({ success: false, error: "Mes inválido" });
    expect(requerirPanel).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("informa un error de lectura que permite reintentar", async () => {
    requerirPanel.mockResolvedValue({ rol: "ADMIN", barberoId: "administrador" });
    findMany.mockRejectedValueOnce(new Error("Falla simulada"));

    await expect(obtenerTurnosDelMes("2026-12")).resolves.toEqual({ success: false, error: "Error al obtener los turnos" });
    await expect(obtenerTurnosDelMes("2026-12")).resolves.toEqual({ success: true, data: [] });
  });
});
