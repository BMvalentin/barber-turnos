import { beforeEach, describe, expect, it, vi } from "vitest";
import { guardarConfiguracionModular } from "@/actions/modulos/configuracion.actions";
import { actualizarConfiguracionModular } from "./actualizar-configuracion";
import { obtenerModulos, requerirModulo } from "./consultas";
import type { IdModulo } from "./catalogo";

const mocks = vi.hoisted(() => ({
  sesion: vi.fn(),
  actorVigente: vi.fn(),
  bloquearConfiguracion: vi.fn(),
  buscarConfiguracion: vi.fn(),
  guardarConfiguracion: vi.fn(),
  registrarAuditoria: vi.fn(),
  transaccion: vi.fn(),
  operativo: vi.fn<(id: IdModulo) => boolean | undefined>(),
  revalidar: vi.fn(),
}));

vi.mock("@/lib/seguridad/requerir-sesion", () => ({ obtenerSesionAutenticada: mocks.sesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar }));
vi.mock("./catalogo", async (importar) => {
  const catalogo = await importar<typeof import("./catalogo")>();
  return { ...catalogo, permiteCambiarModulo: (id: IdModulo) => mocks.operativo(id) ?? catalogo.permiteCambiarModulo(id) };
});
const tx = {
  servicio: { findFirst: async () => null },
  $queryRaw: (consulta: TemplateStringsArray, ...valores: unknown[]) => consulta.join("").includes("FROM configuracion_modulos")
    ? mocks.bloquearConfiguracion(consulta, ...valores)
    : mocks.actorVigente(consulta, ...valores),
  configuracion_modulos: { update: mocks.guardarConfiguracion },
  auditoria_configuracion_modulos: { create: mocks.registrarAuditoria },
};
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaccion, configuracion_modulos: { findUnique: mocks.buscarConfiguracion } } }));

const estadosIniciales = {
  AGENDA_INTERNA: true, RESERVAS_ONLINE: true, COBROS_ONLINE: true, NOTIFICACIONES_TURNOS: true,
  MOVIMIENTOS: false, LIQUIDACIONES_EMPLEADOS: false,
};
const base = { revision: 1, motivo: "  Ajuste aprobado  " };
const desactivarReservas = { ...base, cambios: [{ id: "RESERVAS_ONLINE", habilitado: false }] };
const retirarAgenda = ["AGENDA_INTERNA", "RESERVAS_ONLINE", "COBROS_ONLINE", "NOTIFICACIONES_TURNOS"].map((id) => ({ id, habilitado: false }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.sesion.mockResolvedValue({ user: { id: "operador", role: "DESARROLLADOR", versionAccesoPlataforma: "concesion" } });
  mocks.actorVigente.mockResolvedValue([{ id: "operador" }]);
  const configuracion = { revision: 1, estados: estadosIniciales };
  mocks.bloquearConfiguracion.mockResolvedValue([configuracion]);
  mocks.buscarConfiguracion.mockResolvedValue(configuracion);
  mocks.transaccion.mockImplementation((ejecutar) => ejecutar(tx));
});

describe("modificaciones de módulos", () => {
  it.each([null, "USER", "ADMIN", "EMPLEADO"])("rechaza al actor %s antes de escribir", async (role) => {
    mocks.sesion.mockResolvedValue(role ? { user: { role } } : null);
    await expect(actualizarConfiguracionModular(desactivarReservas)).resolves.toMatchObject({ error: "No autorizado" });
    expect(mocks.transaccion).not.toHaveBeenCalled();
  });

  it("verifica la concesión vigente dentro de la transacción", async () => {
    mocks.actorVigente.mockResolvedValue([]);
    await expect(actualizarConfiguracionModular(desactivarReservas)).resolves.toMatchObject({ error: "No autorizado" });
    expect(mocks.actorVigente).toHaveBeenCalledWith(expect.anything(), "operador", "concesion");
    expect(mocks.bloquearConfiguracion).not.toHaveBeenCalled();
  });

  it("protege los módulos bloqueados en el servidor", async () => {
    mocks.operativo.mockReturnValue(false);
    const entrada = { ...base, cambios: [{ id: "LIQUIDACIONES_EMPLEADOS", habilitado: true }] };
    await expect(actualizarConfiguracionModular(entrada)).resolves.toMatchObject({ error: expect.stringContaining("bloqueados") });
    expect(mocks.guardarConfiguracion).not.toHaveBeenCalled();
    expect(mocks.registrarAuditoria).not.toHaveBeenCalled();
  });

  it("rechaza un lote si queda una dependencia activa y explica cuál", async () => {
    mocks.operativo.mockReturnValue(true);
    await expect(actualizarConfiguracionModular({ ...base, cambios: retirarAgenda.slice(0, 3) })).resolves.toMatchObject({
      errors: { cambios: ["Notificaciones de turnos requiere Agenda interna."] },
    });
    expect(mocks.guardarConfiguracion).not.toHaveBeenCalled();
  });

  it("guarda y audita un lote compatible en una transacción y permite leer la nueva revisión", async () => {
    mocks.operativo.mockReturnValue(true);
    mocks.guardarConfiguracion.mockImplementation(async ({ data }) => {
      mocks.buscarConfiguracion.mockResolvedValue(data);
    });
    await expect(actualizarConfiguracionModular({ ...base, cambios: retirarAgenda })).resolves.toEqual({ success: true, data: { revision: 2 } });
    expect(mocks.transaccion).toHaveBeenCalledTimes(1);
    const esperados = { ...estadosIniciales, AGENDA_INTERNA: false, RESERVAS_ONLINE: false, COBROS_ONLINE: false, NOTIFICACIONES_TURNOS: false };
    expect(mocks.guardarConfiguracion).toHaveBeenCalledWith({
      where: { id: 1 }, data: { estados: esperados, revision: 2, actorId: "operador", modificadaEn: expect.any(Date) },
    });
    expect(mocks.registrarAuditoria).toHaveBeenCalledWith({ data: {
      revision: 2, actorId: "operador", fecha: expect.any(Date), motivo: "Ajuste aprobado",
      cambios: retirarAgenda.map(({ id }) => ({ id, anterior: true, nuevo: false })),
    } });
    await expect(obtenerModulos()).resolves.toMatchObject({ estados: esperados, revision: 2 });
    await expect(requerirModulo("RESERVAS_ONLINE")).rejects.toMatchObject({ causa: "deshabilitado" });
  });

  it("solo permite que una escritura concurrente gane la misma revisión", async () => {
    mocks.operativo.mockReturnValue(true);
    let cola = Promise.resolve();
    mocks.transaccion.mockImplementation((ejecutar) => {
      const resultado = cola.then(() => ejecutar(tx));
      cola = resultado.then(() => undefined);
      return resultado;
    });
    mocks.guardarConfiguracion.mockImplementation(async ({ data }) => {
      mocks.bloquearConfiguracion.mockResolvedValue([data]);
    });
    const resultados = await Promise.all([
      actualizarConfiguracionModular(desactivarReservas),
      actualizarConfiguracionModular({ ...base, cambios: [{ id: "COBROS_ONLINE", habilitado: false }] }),
    ]);
    expect(resultados.filter(({ success }) => success)).toHaveLength(1);
    expect(resultados.filter(({ error }) => error?.includes("Actualizá"))).toHaveLength(1);
    expect(mocks.guardarConfiguracion).toHaveBeenCalledTimes(1);
    expect(mocks.registrarAuditoria).toHaveBeenCalledTimes(1);
  });

  it("rechaza una revisión vencida antes de intentar escribir", async () => {
    await expect(actualizarConfiguracionModular({ ...desactivarReservas, revision: 2 })).resolves.toMatchObject({ error: expect.stringContaining("Actualizá") });
    expect(mocks.guardarConfiguracion).not.toHaveBeenCalled();
  });

  it("solo invalida la ruta tras una transacción exitosa", async () => {
    mocks.operativo.mockReturnValue(false);
    const formulario = new FormData();
    formulario.set("revision", "1");
    formulario.set("motivo", "Ajuste aprobado");
    formulario.append("modulos", "RESERVAS_ONLINE");
    await expect(guardarConfiguracionModular({}, formulario)).resolves.toMatchObject({ success: false });
    expect(mocks.revalidar).not.toHaveBeenCalled();

    mocks.operativo.mockReturnValue(true);
    await expect(guardarConfiguracionModular({}, formulario)).resolves.toMatchObject({ success: true });
    expect(mocks.revalidar).toHaveBeenCalledWith("/", "layout");
  });

  it("aborta la transacción y conserva la caché si falla la escritura de auditoría", async () => {
    mocks.operativo.mockReturnValue(true);
    mocks.registrarAuditoria.mockRejectedValue(new Error("Fallo de escritura"));
    await expect(actualizarConfiguracionModular(desactivarReservas)).rejects.toThrow("Fallo de escritura");
    expect(mocks.guardarConfiguracion).toHaveBeenCalledTimes(1);
    expect(mocks.revalidar).not.toHaveBeenCalled();
  });

  it("distingue la falta de inicialización de un error de la base", async () => {
    mocks.buscarConfiguracion.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("Base inaccesible"));
    await expect(obtenerModulos()).resolves.toEqual({ estado: "no-inicializada" });
    await expect(obtenerModulos()).rejects.toThrow("Base inaccesible");
  });
});
