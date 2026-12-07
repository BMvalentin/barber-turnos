import { describe, expect, it, vi } from "vitest";
import { calcularFinanzas, calcularProyeccion } from "./finanzas";
import { generarCsv } from "./exportar";
import { leerFiltrosMetricas } from "./periodos";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const actual = new Date("2026-05-30T16:00:00Z");

describe("períodos de Métricas", () => {
  it("alinea un mes parcial con un mes anterior más corto", () => {
    const f = leerFiltrosMetricas({}, actual);
    expect(f.rango).toEqual({ desde: "2026-05-01", hasta: "2026-05-30" });
    const febrero = leerFiltrosMetricas({}, new Date("2026-03-30T16:00:00Z"));
    expect(febrero.comparable.hasta).toBe("2026-03-28");
    expect(febrero.previo).toEqual({ desde: "2026-02-01", hasta: "2026-02-28" });
  });

  it("compara los meses finalizados completos", () => {
    const f = leerFiltrosMetricas({ periodo: "mes-especifico", mes: "2026-03" }, actual);
    expect(f.rango.hasta).toBe("2026-03-31");
    expect(f.previo?.hasta).toBe("2026-02-28");
  });

  it("usa el lunes y respeta el cambio de día en Buenos Aires", () => {
    const f = leerFiltrosMetricas({ periodo: "semana" }, new Date("2026-11-30T01:59:00Z"));
    expect(f.rango).toEqual({ desde: "2026-11-23", hasta: "2026-11-29" });
    expect(f.previo).toEqual({ desde: "2026-11-16", hasta: "2026-11-22" });
  });

  it("limita rangos personalizados y desactiva la comparación a pedido", () => {
    const f = leerFiltrosMetricas({ periodo: "personalizado", desde: "2023-01-01", hasta: "2026-04-01", comparar: "no" }, actual);
    expect(f.errorRango).toBe(true);
    expect(f.previo).toBeNull();
  });

  it("conserva las vistas y filtros de agenda y liquidaciones en la URL", () => {
    const agenda = leerFiltrosMetricas({ empleado: "1", servicio: "1", vista: "servicios", detalle: "agenda" }, actual);
    const equipo = leerFiltrosMetricas({ empleado: "1", vista: "empleados", detalle: "pagos" }, actual);
    expect(agenda).toMatchObject({ vista: "servicios", empleado: "1", servicio: "1", detalle: "agenda" });
    expect(equipo).toMatchObject({ vista: "empleados", empleado: "1", detalle: "pagos" });
  });
});

describe("fórmulas de caja", () => {
  it("preserva un resultado negativo, devuelve margen ausente sin ingresos y distingue días activos", () => {
    const f = calcularFinanzas([{ fecha: "2026-04-01", tipo: "EGRESO", importe: BigInt(25025), maximo: BigInt(25025), operaciones: 1 }],
      { desde: "2026-04-01", hasta: "2026-04-03" });
    expect(f).toMatchObject({ neto: -BigInt(25025), margen: null, negativos: 1, diasActivos: 1, dias: 3 });
    expect(f.serie[2].acumulado).toBe(-BigInt(25025));
  });

  it("proyecta solo el mes actual con siete días y operaciones en tres días", () => {
    const f = leerFiltrosMetricas({}, new Date("2026-05-10T10:00:00Z"));
    const datos = ["01", "02", "03"].map((dia) => ({
      fecha: `2026-05-${dia}`, tipo: "INGRESO" as const, importe: 1000, maximo: 1000, operaciones: 1,
    }));
    expect(calcularProyeccion(f, calcularFinanzas(datos, f.rango))).toMatchObject({ ingresos: BigInt(9300), neto: BigInt(9300) });
    expect(calcularProyeccion(f, calcularFinanzas(datos.slice(0, 2), f.rango))).toBeNull();
    const historico = leerFiltrosMetricas({ periodo: "mes-anterior" }, new Date("2026-06-05T10:00:00Z"));
    expect(calcularProyeccion(historico, calcularFinanzas(datos, historico.rango))).toBeNull();
  });
});

it("neutraliza fórmulas en CSV y conserva importes monetarios exactos", () => {
  const csv = generarCsv([{ nombre: "Totales", encabezado: ["Categoría", "Importe"], filas: [
    ['  =HYPERLINK("https://example.com")', -BigInt("12345678901234567")],
  ] }]);
  expect(csv).toContain('"\'  =HYPERLINK(""https://example.com"")"');
  expect(csv).toContain('"-123456789012345,67"');
});
