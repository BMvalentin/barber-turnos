import { beforeEach, describe, expect, it, vi } from "vitest";
import { registrarMovimiento } from "./movimientos.actions";

const dobles = vi.hoisted(() => ({
  consulta: vi.fn(),
  guardar: vi.fn(),
  admin: vi.fn(),
}));
const cajaId = "0664ff4f-e874-495b-ab55-9d7d0dd6947d";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/seguridad/requerir-admin", () => ({ requerirAdmin: dobles.admin }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (operacion: (tx: { $queryRaw: typeof dobles.consulta; movimiento: { create: typeof dobles.guardar } }) => unknown) =>
      operacion({ $queryRaw: dobles.consulta, movimiento: { create: dobles.guardar } }),
  },
}));

function ingreso() {
  const datos = new FormData();
  for (const [clave, valor] of Object.entries({
    solicitud: "1af71cd5-3b07-4ef9-a18b-02bd76c201d2", cajaId, tipo: "INGRESO", importe: "250,75",
    moneda: "ARS", categoriaId: "ingreso-servicios", medioId: "efectivo",
    descripcion: "Ingreso de prueba", observaciones: "",
  })) datos.set(clave, valor);
  return datos;
}

describe("registro de movimientos", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dobles.admin.mockResolvedValue({ user: { id: "admin" } });
  });

  it("bloquea la caja y los catálogos antes de guardar el ingreso", async () => {
    dobles.consulta.mockImplementation(async (sql: TemplateStringsArray) => {
      const consulta = sql.join("?");
      expect(consulta).toContain("FOR UPDATE");
      if (consulta.includes("FROM caja")) return [{ id: cajaId, saldoInicial: BigInt(100) }];
      if (consulta.includes("medio_financiero")) return [{ esEfectivo: true }];
      return [{ id: "activo" }];
    });

    await expect(registrarMovimiento({}, ingreso())).resolves.toMatchObject({ success: true });
    expect(dobles.consulta).toHaveBeenCalledTimes(3);
    expect(dobles.consulta.mock.calls[0]?.[0].join("?")).toContain("FROM caja");
    expect(dobles.guardar).toHaveBeenCalledWith({ data: expect.objectContaining({
      centavos: BigInt(25075), moneda: "ARS", cajaId, enEfectivo: true,
    }) });
  });

  it("rechaza el formulario de una caja anterior aunque se haya abierto otra", async () => {
    dobles.consulta.mockResolvedValueOnce([{ id: "caja-distinta" }]);

    await expect(registrarMovimiento({}, ingreso())).resolves.toMatchObject({
      success: false, error: "La caja cambió o ya se cerró. Actualizá la página.",
    });
    expect(dobles.guardar).not.toHaveBeenCalled();
  });

  it("rechaza el registro de un usuario sin permisos de administración", async () => {
    dobles.admin.mockResolvedValue(null);

    await expect(registrarMovimiento({}, ingreso())).resolves.toMatchObject({
      success: false, error: "No autorizado",
    });
    expect(dobles.consulta).not.toHaveBeenCalled();
    expect(dobles.guardar).not.toHaveBeenCalled();
  });

  it("informa un error de consulta sin registrar el movimiento", async () => {
    dobles.consulta.mockRejectedValue(new Error("Error de base de datos"));

    await expect(registrarMovimiento({}, ingreso())).resolves.toMatchObject({
      success: false, error: "No se pudo guardar el movimiento en este momento. Intentá de nuevo.",
    });
    expect(dobles.guardar).not.toHaveBeenCalled();
  });
});
