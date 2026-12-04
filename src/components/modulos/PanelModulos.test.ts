import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PanelModulos from "./PanelModulos";

const mocks = vi.hoisted(() => ({ configuracion: vi.fn(), historial: vi.fn() }));
vi.mock("@/lib/modulos/consultas", () => ({
  obtenerModulos: mocks.configuracion,
  obtenerHistorialModular: mocks.historial,
}));
vi.mock("@/actions/modulos/configuracion.actions", () => ({ guardarConfiguracionModular: vi.fn() }));

describe("panel Módulos", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    mocks.configuracion.mockReset();
    mocks.historial.mockReset();
    mocks.historial.mockResolvedValue({ eventos: [] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("presenta la configuración vigente, los interruptores según sus dependencias y el historial", async () => {
    const fecha = new Date("2026-12-03T12:05:00Z");
    mocks.configuracion.mockResolvedValue({ estado: "inicializada", modificadaEn: fecha, revision: 3, estados: {
      AGENDA_INTERNA: true, RESERVAS_ONLINE: true, COBROS_ONLINE: false, NOTIFICACIONES_TURNOS: true,
      MOVIMIENTOS: false, LIQUIDACIONES_EMPLEADOS: false,
    } });
    mocks.historial.mockResolvedValue({ eventos: [{
      revision: 3, fecha, actorId: "operador-123", motivo: "Cambio aprobado", cambios: [{ id: "COBROS_ONLINE", anterior: true, nuevo: false }],
    }], siguiente: 3 });

    const pagina = renderToStaticMarkup(await PanelModulos({ antes: 4 }));
    expect(mocks.historial).toHaveBeenCalledWith(4);
    const controles = pagina.match(/<input[^>]*role="switch"[^>]*>/g) ?? [];
    expect(controles).toHaveLength(6);
    expect(controles.filter((control) => !control.includes('disabled=""'))).toEqual([...["AGENDA_INTERNA", "RESERVAS_ONLINE", "COBROS_ONLINE", "NOTIFICACIONES_TURNOS", "MOVIMIENTOS", "LIQUIDACIONES_EMPLEADOS"].map((id) => expect.stringContaining(`name="${id}"`))]);
    expect(controles.filter((control) => control.includes('checked=""'))).toHaveLength(3);
    expect(pagina).toContain("Siempre activo");
    expect(pagina).toContain("3 habilitados · 3 deshabilitados");
    expect(pagina).toContain("Cobros online de habilitado a deshabilitado");
    expect(pagina).toContain("operador-123");
    expect(pagina).toContain("?antes=3#historial-modulos");
  });

  it("diferencia los estados todavía no inicializados de un error de lectura", async () => {
    mocks.configuracion.mockResolvedValueOnce({ estado: "no-inicializada" }).mockRejectedValueOnce(new Error("Conexión"));
    const sinInicializar = renderToStaticMarkup(await PanelModulos({}));
    expect(sinInicializar).toContain("todavía no está inicializada");
    expect(sinInicializar).not.toContain("0 habilitados");

    const registro = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const error = renderToStaticMarkup(await PanelModulos({}));
      expect(error).toContain("No se pudo consultar");
      expect(error).not.toContain("todavía no está inicializada");
    } finally {
      registro.mockRestore();
    }
  });
});
