import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { OpcionDesplegable } from "@/components/ui/SelectorDesplegable";
import FeriadosYCierresPage from "./page";

const mocks = vi.hoisted(() => ({
  requerirPanel: vi.fn(),
  obtenerBarberosParaSelector: vi.fn(),
}));

vi.mock("@/lib/seguridad/requerir-admin", () => ({ requerirPanel: mocks.requerirPanel }));
vi.mock("@/lib/consultas/obtener-barberos-para-selector", () => ({
  obtenerBarberosParaSelector: mocks.obtenerBarberosParaSelector,
}));
vi.mock("@/lib/consultas/obtener-excepciones-activas", () => ({
  obtenerExcepcionesActivas: async () => [],
}));
vi.mock("@/actions/excepciones/crear.actions", () => ({ createExcepcion: vi.fn() }));
vi.mock("@/components/horarios/feriados-y-cierres/ListaFeriadosYCierres", () => ({
  ListaFeriadosYCierres: () => null,
}));
vi.mock("@/hooks/useRetroalimentacionAccion", () => ({ useRetroalimentacionAccion: () => ({ retroalimentar: vi.fn() }) }));
vi.mock("@/components/ui/SelectorDesplegable", () => ({
  default: ({ opciones, name }: { opciones: OpcionDesplegable[]; name: string }) =>
    React.createElement("select", { name }, opciones.map(({ valor, etiqueta }) =>
      React.createElement("option", { key: valor, value: valor }, etiqueta))),
}));

beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.requerirPanel.mockResolvedValue({
    rol: "ADMIN",
    barberoId: "perfil-de-juan",
    session: { user: { id: "cuenta-de-juan", name: "Juan" } },
  });
  mocks.obtenerBarberosParaSelector.mockResolvedValue([{ id: "otro-barbero", nombre: "Otro barbero" }]);
});

afterEach(() => vi.unstubAllGlobals());

it("ofrece el perfil del administrador aunque el catálogo del equipo lo omita", async () => {
  const html = renderToStaticMarkup(await FeriadosYCierresPage());
  expect(html).toContain('<option value="">Toda la barbería</option>');
  expect(html).toContain('<option value="perfil-de-juan">Juan (mi perfil)</option>');
  expect(html).toContain('<option value="otro-barbero">Otro barbero</option>');
});

it("muestra el perfil propio una sola vez si también está en el catálogo", async () => {
  mocks.obtenerBarberosParaSelector.mockResolvedValue([{ id: "perfil-de-juan", nombre: "Juan" }]);
  const html = renderToStaticMarkup(await FeriadosYCierresPage());
  expect(html.match(/value="perfil-de-juan"/g)).toHaveLength(1);
});
