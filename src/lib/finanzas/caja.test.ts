import { beforeEach, describe, expect, it, vi } from "vitest";
import { calcularSaldosCaja, saldosCierreCaja } from "./caja";

const agrupar = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { movimiento: { groupBy: agrupar } } }));

describe("saldos de caja", () => {
  beforeEach(() => vi.resetAllMocks());

  it("suma el saldo inicial al efectivo de ARS y calcula los demás medios por moneda", async () => {
    agrupar.mockResolvedValue([
      { moneda: "ARS", tipo: "INGRESO", enEfectivo: true, _sum: { centavos: BigInt(2200) } },
      { moneda: "ARS", tipo: "EGRESO", enEfectivo: true, _sum: { centavos: BigInt(1200) } },
      { moneda: "ARS", tipo: "INGRESO", enEfectivo: false, _sum: { centavos: BigInt(1400) } },
      { moneda: "ARS", tipo: "EGRESO", enEfectivo: false, _sum: { centavos: BigInt(2500) } },
      { moneda: "USD", tipo: "INGRESO", enEfectivo: true, _sum: { centavos: BigInt(700) } },
    ]);

    const saldos = await calcularSaldosCaja({ id: "caja-prueba", saldoInicial: BigInt(10100) });
    expect(saldosCierreCaja.parse(saldos)).toEqual([
      { moneda: "ARS", efectivo: "11100", otrosMedios: "-1100" },
      { moneda: "USD", efectivo: "700", otrosMedios: "0" },
    ]);
    expect(agrupar).toHaveBeenCalledWith(expect.objectContaining({
      where: { cajaId: "caja-prueba", anuladoEn: null },
    }));
  });

  it("incluye ambos saldos al cerrar una caja sin movimientos", async () => {
    agrupar.mockResolvedValue([]);

    await expect(calcularSaldosCaja({ id: "caja-prueba", saldoInicial: BigInt(0) })).resolves.toEqual([
      { moneda: "ARS", efectivo: "0", otrosMedios: "0" },
    ]);
  });
});
