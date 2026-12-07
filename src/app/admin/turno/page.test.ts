import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminTurnoPage from "./page";

const mocks = vi.hoisted(() => ({
  requerirPanel: vi.fn(),
  obtenerBarberoPropioParaAgenda: vi.fn(),
  obtenerBarberosFiltroTurnos: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: (ruta: string) => { throw new Error(ruta); } }));
vi.mock("@/components/turno/gestion/TurnoManager", () => ({ default: vi.fn() }));
vi.mock("@/lib/seguridad/requerir-admin", () => ({ requerirPanel: mocks.requerirPanel }));
vi.mock("@/lib/consultas/obtener-barberos-filtro-turnos", () => ({
  obtenerBarberosFiltroTurnos: mocks.obtenerBarberosFiltroTurnos,
  obtenerBarberoPropioParaAgenda: mocks.obtenerBarberoPropioParaAgenda,
}));
vi.mock("@/lib/obtener-config-cacheada", () => ({ obtenerConfigCacheada: vi.fn().mockResolvedValue(null) }));

const empleado = { id: "empleado", nombre: "Profesional del equipo", estado: true };
const administrador = { id: "perfil-admin", nombre: "Profesional administrador", estado: true };

describe("agenda administrativa", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    mocks.obtenerBarberosFiltroTurnos.mockClear();
    mocks.requerirPanel.mockResolvedValue({
      rol: "ADMIN",
      barberoId: administrador.id,
      session: { user: { id: "cuenta-admin" } },
    });
    mocks.obtenerBarberoPropioParaAgenda.mockResolvedValue(administrador);
    mocks.obtenerBarberosFiltroTurnos.mockResolvedValue([empleado]);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("restringe la ruta de Agenda para personas sin acceso al panel", async () => {
    mocks.requerirPanel.mockResolvedValue(null);
    await expect(AdminTurnoPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("/dashboard");
    expect(mocks.obtenerBarberosFiltroTurnos).not.toHaveBeenCalled();
  });

  it("usa el filtro del equipo para la agenda general y difiere el catálogo de reservas", async () => {
    const pagina = await AdminTurnoPage({ searchParams: Promise.resolve({}) });

    expect(pagina.props).toMatchObject({
      barberosFiltro: [empleado],
      barberoIdInicial: "",
    });
    expect(pagina.props).not.toHaveProperty("initialBarberos");
  });

  it("selecciona el propio perfil de barbero cuando el administrador abre su agenda personal", async () => {
    const pagina = await AdminTurnoPage({ searchParams: Promise.resolve({ agenda: "personal" }) });

    expect(pagina.props).toMatchObject({
      barberosFiltro: [administrador, empleado],
      barberoIdInicial: administrador.id,
    });
  });
});
