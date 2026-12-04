import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATALOGO_MODULOS, IDS_MODULOS, NUCLEO, permiteCambiarModulo } from "./catalogo";
import { esquemaCambioConfiguracion, esquemaEstadosModulos, validarDependenciasModulos } from "./configuracion";

describe("catálogo y arranque compatible", () => {
  const iniciales = esquemaEstadosModulos.parse(Object.fromEntries(
    IDS_MODULOS.map((id) => [id, CATALOGO_MODULOS[id].habilitadoInicialmente]),
  ));

  it("siembra los valores del catálogo con una operación que preserva la fila existente", () => {
    const migracion = readFileSync(new URL("../../../prisma/migrations/20261203130000_infraestructura_modular/migration.sql", import.meta.url), "utf8");
    const json = migracion.match(/VALUES \(1, '([^']+)'\)\s+ON DUPLICATE KEY UPDATE `id` = `id`;/)?.[1];
    expect(json).toBeDefined();
    expect(esquemaEstadosModulos.parse(JSON.parse(json ?? "null"))).toEqual(iniciales);
    expect(iniciales).toEqual({
      AGENDA_INTERNA: true, RESERVAS_ONLINE: true, COBROS_ONLINE: true, NOTIFICACIONES_TURNOS: true,
      MOVIMIENTOS: false, LIQUIDACIONES_EMPLEADOS: false,
    });
    expect(migracion).not.toMatch(/PageConfig|configuracion_mercadopago|suscripcion_push/);
    expect(IDS_MODULOS.filter(permiteCambiarModulo)).toEqual(["AGENDA_INTERNA", "RESERVAS_ONLINE", "COBROS_ONLINE", "NOTIFICACIONES_TURNOS", "MOVIMIENTOS", "LIQUIDACIONES_EMPLEADOS"]);
  });

  it("detecta todas las dependencias que quedarían activas sin Agenda", () => {
    expect(validarDependenciasModulos({ ...iniciales, AGENDA_INTERNA: false })).toEqual([
      { modulo: "RESERVAS_ONLINE", requerido: "AGENDA_INTERNA" },
      { modulo: "COBROS_ONLINE", requerido: "AGENDA_INTERNA" },
      { modulo: "NOTIFICACIONES_TURNOS", requerido: "AGENDA_INTERNA" },
    ]);
  });

  it.each(["MOVIMIENTOS", "LIQUIDACIONES_EMPLEADOS"] as const)("permite operar %s de forma independiente", (id) => {
    const estados = esquemaEstadosModulos.parse(Object.fromEntries(IDS_MODULOS.map((modulo) => [modulo, modulo === id])));
    expect(validarDependenciasModulos(estados)).toEqual([]);
  });

  it("mantiene el Núcleo fuera de las configuraciones y rechaza IDs repetidos", () => {
    expect(NUCLEO.siempreActivo).toBe(true);
    expect(esquemaCambioConfiguracion.safeParse({ revision: 1, motivo: "Prueba", cambios: [{ id: "NUCLEO", habilitado: false }] }).success).toBe(false);
    const repetido = { id: "AGENDA_INTERNA", habilitado: false };
    expect(esquemaCambioConfiguracion.safeParse({ revision: 1, motivo: "Prueba", cambios: [repetido, repetido] }).success).toBe(false);
  });
});
