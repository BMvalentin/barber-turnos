import { describe, expect, it } from "vitest";
import { DECORACIONES_TEMPORALES_PREDETERMINADAS, esquemaDecoracionesTemporales } from "./esquema";
import { obtenerDecoracionesProgramadas } from "./obtener-decoraciones-activas";

function crearNavidad(inicio: string, fin: string, habilitada = true) {
  return {
    navidad: {
      ...DECORACIONES_TEMPORALES_PREDETERMINADAS.navidad,
      habilitada,
      inicio,
      fin,
    },
  };
}

describe("decoraciones temporales", () => {
  it("programa el inicio y vence según el día de Buenos Aires, incluyendo el día final completo", () => {
    const programacion = crearNavidad("2026-12-04", "2026-12-05");

    const antesDelInicio = obtenerDecoracionesProgramadas(programacion, new Date("2026-12-04T02:59:59.999Z"));
    expect(antesDelInicio).toHaveLength(1);
    expect(antesDelInicio[0].iniciaEn).toBe(new Date("2026-12-04T03:00:00.000Z").getTime());
    expect(obtenerDecoracionesProgramadas(programacion, new Date("2026-12-04T03:00:00.000Z"))).toHaveLength(1);
    expect(obtenerDecoracionesProgramadas(programacion, new Date("2026-12-06T02:59:59.999Z"))).toHaveLength(1);
    expect(obtenerDecoracionesProgramadas(programacion, new Date("2026-12-06T03:00:00.000Z"))).toHaveLength(0);
  });

  it("no aplica una decoración apagada ni una configuración inválida", () => {
    expect(obtenerDecoracionesProgramadas(crearNavidad("2026-12-01", "2026-12-31", false), new Date("2026-12-05T12:00:00Z"))).toHaveLength(0);
    expect(obtenerDecoracionesProgramadas({ navidad: { habilitada: true } }, new Date("2026-12-05T12:00:00Z"))).toHaveLength(0);
  });

  it("rechaza intervalos activos con el final anterior al inicio", () => {
    const resultado = esquemaDecoracionesTemporales.safeParse(crearNavidad("2026-12-31", "2026-12-01"));
    expect(resultado.success).toBe(false);
  });
});
