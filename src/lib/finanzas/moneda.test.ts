import { describe, expect, it } from "vitest";
import { formatearCentavos, importeFinanciero } from "./moneda";
import { periodosFinancieros, rangoFinanciero } from "./fechas";

describe("importes y períodos financieros", () => {
  it("opera en centavos exactos sin números fraccionales ni notación exponencial", () => {
    expect(importeFinanciero.parse("0,10") + importeFinanciero.parse("0.20")).toBe(BigInt(30));
    expect(importeFinanciero.parse("999999999999,99")).toBe(BigInt("99999999999999"));
    expect(formatearCentavos(BigInt(-1), "ARS")).toContain("-ARS");
    for (const importe of ["1,005", "1e3", "-3", "Infinity"]) expect(importeFinanciero.safeParse(importe).success).toBe(false);
  });

  it("cierra el rango al comienzo del día siguiente en la zona del comercio", () => {
    const rango = rangoFinanciero("2026-12-03", "2026-12-03");
    expect(rango.gte?.toISOString()).toBe("2026-12-03T03:00:00.000Z");
    expect(rango.lt?.toISOString()).toBe("2026-12-04T03:00:00.000Z");
    expect(periodosFinancieros(new Date("2026-12-03T17:00:00Z"))[1].rango.gte?.toISOString()).toBe("2026-11-30T03:00:00.000Z");
  });
});
