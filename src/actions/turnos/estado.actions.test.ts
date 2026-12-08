import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  transaccion: vi.fn(),
  registrarEvento: vi.fn(),
  requerirAdmin: vi.fn(),
  actualizarEnTransaccion: vi.fn(),
  enviarCancelacion: vi.fn(),
  enviarTurno: vi.fn(),
  enviarBarbero: vi.fn(),
  enviarPush: vi.fn(),
  after: vi.fn<(tarea: () => unknown) => void>(),
  serializar: vi.fn(),
  revalidarTurno: vi.fn(),
  revalidarVentas: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { turno: { findUnique: mocks.findUnique }, $transaction: mocks.transaccion } }));
vi.mock("@/lib/finanzas/caja", () => ({ bloquearCajaAbierta: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/finanzas/integraciones", () => ({
  registrarEventoFinanciero: mocks.registrarEvento,
  registrarEventoFinancieroNuevo: mocks.registrarEvento,
}));
vi.mock("@/lib/seguridad/requerir-admin", () => ({ requerirAdmin: mocks.requerirAdmin }));
vi.mock("@/lib/turnos/actualizar-turno-en-transaccion", () => ({
  actualizarTurnoEnTransaccion: mocks.actualizarEnTransaccion,
}));
vi.mock("@/lib/email/enviar-email-cancelacion-turno-seguro", () => ({
  enviarEmailCancelacionTurnoSeguro: mocks.enviarCancelacion,
}));
vi.mock("@/lib/email/enviar-email-turno-seguro", () => ({ enviarEmailTurnoSeguro: mocks.enviarTurno }));
vi.mock("@/lib/email/enviar-email-turno-barbero-seguro", () => ({ enviarEmailTurnoBarberoSeguro: mocks.enviarBarbero }));
vi.mock("@/lib/notificaciones/enviar-aviso-push-turno", () => ({ enviarAvisoPushTurno: mocks.enviarPush }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/lib/revalidar/revalidar-cache-turno", () => ({
  revalidarCacheTurno: mocks.revalidarTurno,
  revalidarVentasTurnos: mocks.revalidarVentas,
}));
vi.mock("@/lib/serializar-turno-con-detalle", () => ({ serializarTurnoConDetalle: mocks.serializar }));

import { actualizarEstadoPagoTurno, actualizarTurno } from "./estado.actions";
import { confirmarTurno } from "./confirmar.actions";

const fecha = new Date("2026-12-10T15:00:00.000Z");
const turno = {
  servicioId: "servicio-1",
  barberoId: "barbero-1",
  horarioReservado: fecha,
  estado: "PENDIENTE",
  estadoPago: "PENDIENTE",
};
const turnoCancelado = {
  id: "turno-1",
  userId: "cliente-1",
  servicioId: "servicio-1",
  barberoId: "barbero-1",
  horarioReservado: fecha,
  estado: "CANCELADO",
  estadoPago: "RECHAZADO",
  user: { email: "cliente@example.com", esInvitado: false },
  barbero: { email: "barbero@example.com" },
  servicio: { nombre: "Corte" },
};

function formularioCancelacion(): FormData {
  const formData = new FormData();
  formData.set("id", "turno-1");
  formData.set("estado", "CANCELADO");
  return formData;
}

describe("actualizarTurno: cancelación administrativa", () => {
  beforeEach(() => {
    mocks.findUnique.mockResolvedValue(turno);
    mocks.requerirAdmin.mockResolvedValue({ user: { id: "admin-1" } });
    mocks.actualizarEnTransaccion.mockResolvedValue({
      ok: true,
      turno: turnoCancelado,
      turnoAnterior: turno,
    });
    mocks.enviarCancelacion.mockResolvedValue(undefined);
  });

  afterEach(() => vi.clearAllMocks());

  it("envía la notificación administrativa tras la transición", async () => {
    const resultado = await actualizarTurno({}, formularioCancelacion());

    expect(resultado.success).toBe(true);
    expect(mocks.enviarCancelacion).not.toHaveBeenCalled();
    expect(mocks.enviarTurno).not.toHaveBeenCalled();
    await mocks.after.mock.lastCall?.[0]();
    expect(mocks.enviarCancelacion.mock.calls).toEqual([[turnoCancelado, "ADMINISTRADOR"]]);
    expect(mocks.enviarPush.mock.calls).toEqual([[turnoCancelado, "CANCELADO"]]);
  });

  it("no reenvía el evento si el turno ya estaba cancelado", async () => {
    mocks.actualizarEnTransaccion.mockResolvedValue({
      ok: true,
      turno: turnoCancelado,
      turnoAnterior: turnoCancelado,
    });

    await actualizarTurno({}, formularioCancelacion());

    expect(mocks.enviarCancelacion).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("no envía avisos cuando la transición es rechazada", async () => {
    mocks.actualizarEnTransaccion.mockResolvedValue({ ok: false, error: "Horario ocupado" });

    const resultado = await actualizarTurno({}, formularioCancelacion());

    expect(resultado.success).toBe(false);
    expect(mocks.enviarCancelacion).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("identifica la agenda que debe refrescarse si al reprogramar se ocupó el horario", async () => {
    const horario = "2099-12-15T15:30:00.000Z";
    const formulario = new FormData();
    formulario.set("id", "turno-1");
    formulario.set("barberoId", "barbero-2");
    formulario.set("horarioReservado", horario);
    mocks.actualizarEnTransaccion.mockResolvedValue({ ok: false, error: "Horario ocupado" });

    expect(await actualizarTurno({}, formulario)).toEqual({
      success: false,
      error: "Horario ocupado",
      horarioNoDisponible: { barberoId: "barbero-2", horario },
    });
  });
});

describe("actualizarTurno: turnos completados", () => {
  afterEach(() => vi.clearAllMocks());

  it.each(["CONFIRMADO"])("guarda desde %s sin enviar correos", async (estadoAnterior) => {
    const turnoAnterior = { ...turno, estado: estadoAnterior };
    const turnoCompletado = { ...turnoCancelado, estado: "COMPLETADO", estadoPago: turnoAnterior.estadoPago };
    mocks.findUnique.mockResolvedValue(turnoAnterior);
    mocks.requerirAdmin.mockResolvedValue({ user: { id: "admin-1" } });
    mocks.actualizarEnTransaccion.mockResolvedValue({ ok: true, turno: turnoCompletado, turnoAnterior });
    mocks.serializar.mockReturnValue(turnoCompletado);

    const formulario = new FormData();
    formulario.set("id", turnoCompletado.id);
    formulario.set("estado", turnoCompletado.estado);

    expect(await actualizarTurno({}, formulario)).toEqual({ success: true, data: turnoCompletado });
    expect(mocks.enviarTurno).not.toHaveBeenCalled();
    expect(mocks.enviarBarbero).not.toHaveBeenCalled();
    expect(mocks.enviarCancelacion).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });
});

describe("cobros manuales desde el listado", () => {
  const cobroBase = {
    ...turno, id: "turno-1", userId: "cliente-1", estado: "CONFIRMADO", metodoPago: null,
    tipoPago: null, mpPreferenceId: null, precioCongelado: 1000, seniaCongelada: 200,
  };

  function prepararCobro(inicial: typeof cobroBase | (Omit<typeof cobroBase, "metodoPago" | "tipoPago" | "mpPreferenceId"> & {
    metodoPago: "MERCADO_PAGO";
    tipoPago: "SEÑA";
    mpPreferenceId: string;
  }) | null, mediosPrevios: { referencia: string; medioId: string; movimientoId: null }[] = []) {
    let turnoPersistido = inicial;
    const actualizar = vi.fn();
    const bloquearYLeer = vi.fn(() => turnoPersistido ? [turnoPersistido] : []);
    mocks.transaccion.mockImplementation(async (callback) => {
      let turnoEnTransaccion = turnoPersistido;
      actualizar.mockImplementation(({ where, data }) => {
        if (!turnoEnTransaccion || where.estadoPago !== turnoEnTransaccion.estadoPago) return { count: 0 };
        turnoEnTransaccion = { ...turnoEnTransaccion, estadoPago: data.estadoPago };
        return { count: 1 };
      });
      const resultado = await callback({
        $queryRaw: bloquearYLeer,
        turno: { updateMany: actualizar },
        evento_financiero: {
          findMany: ({ where }: { where: { id?: { in: string[] } } }) => {
            const ingresos = mocks.registrarEvento.mock.calls.map(([, evento]) => ({ ...evento, movimientoId: null }));
            const ids = where.id?.in;
            return ids ? ingresos.filter((ingreso) => ids.includes(ingreso.id)) : [...mediosPrevios, ...ingresos];
          },
        },
      });
      turnoPersistido = turnoEnTransaccion;
      return resultado;
    });
    return { actualizar, bloquearYLeer };
  }

  beforeEach(() => {
    mocks.requerirAdmin.mockResolvedValue({ user: { id: "admin-1" } });
  });

  afterEach(() => vi.clearAllMocks());

  it("devuelve la transferencia registrada al cargar una seña y evita repetir el ingreso", async () => {
    const { actualizar, bloquearYLeer } = prepararCobro(cobroBase);

    await expect(actualizarEstadoPagoTurno("turno-1", "SEÑADO", "PENDIENTE", "TRANSFERENCIA")).resolves.toMatchObject({
      success: true, data: { estadoPago: "SEÑADO", mediosCobro: ["TRANSFERENCIA"] },
    });
    expect(mocks.registrarEvento).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      referencia: "turno-1", medioId: "transferencia", importe: BigInt(20000),
    }), null);
    expect(bloquearYLeer).toHaveBeenCalledTimes(1);
    expect(actualizar).toHaveBeenCalledTimes(1);
    expect(mocks.revalidarVentas).toHaveBeenCalledTimes(1);
    expect(mocks.revalidarTurno).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();

    await expect(actualizarEstadoPagoTurno("turno-1", "SEÑADO", "PENDIENTE", "EFECTIVO")).resolves.toMatchObject({
      success: false, data: { estadoPago: "SEÑADO", mediosCobro: ["TRANSFERENCIA"] },
    });
    expect(mocks.registrarEvento).toHaveBeenCalledTimes(1);
    expect(actualizar).toHaveBeenCalledTimes(1);
    expect(mocks.revalidarVentas).toHaveBeenCalledTimes(1);
  });

  it("registra en efectivo solo el saldo y conserva la seña de Mercado Pago", async () => {
    prepararCobro(
      { ...cobroBase, estadoPago: "SEÑADO", metodoPago: "MERCADO_PAGO", tipoPago: "SEÑA", mpPreferenceId: "preferencia" },
      [{ referencia: "turno-1", medioId: "mercado-pago", movimientoId: null }],
    );

    await expect(actualizarEstadoPagoTurno("turno-1", "PAGADO", "SEÑADO", "EFECTIVO")).resolves.toMatchObject({
      success: true, data: { estadoPago: "PAGADO", metodoPago: "MERCADO_PAGO", mediosCobro: ["MERCADO_PAGO", "EFECTIVO"] },
    });
    expect(mocks.registrarEvento).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      medioId: "efectivo", importe: BigInt(80000),
    }), null);
  });

  function formularioMixto(efectivo: string, transferencia: string) {
    const datos = new FormData();
    datos.set("medioCobroManual", "MIXTO");
    datos.set("importeEfectivo", efectivo);
    datos.set("importeTransferencia", transferencia);
    return datos;
  }

  it("registra el pago total con ambos medios e identifica cada importe", async () => {
    prepararCobro(cobroBase);
    const datos = formularioMixto("600,25", "399.75");

    await expect(actualizarEstadoPagoTurno("turno-1", "PAGADO", "PENDIENTE", datos)).resolves.toMatchObject({
      success: true, data: { estadoPago: "PAGADO", mediosCobro: ["EFECTIVO", "TRANSFERENCIA"] },
    });
    expect(mocks.registrarEvento.mock.calls.map(([, cobro]) => [cobro.medioId, cobro.importe])).toEqual([
      ["efectivo", BigInt(60025)], ["transferencia", BigInt(39975)],
    ]);

    await expect(actualizarEstadoPagoTurno("turno-1", "PAGADO", "PENDIENTE", datos)).resolves.toMatchObject({
      success: false, data: { mediosCobro: ["EFECTIVO", "TRANSFERENCIA"] },
    });
    expect(mocks.registrarEvento).toHaveBeenCalledTimes(2);
  });

  it("compara un cobro mixto del saldo contra la deuda luego de descontar la seña", async () => {
    prepararCobro({ ...cobroBase, estadoPago: "SEÑADO" });

    await expect(actualizarEstadoPagoTurno("turno-1", "PAGADO", "SEÑADO", formularioMixto("400", "401"))).resolves.toMatchObject({
      success: false, error: expect.stringContaining("deben sumar"),
    });
    expect(mocks.registrarEvento).not.toHaveBeenCalled();

    await expect(actualizarEstadoPagoTurno("turno-1", "PAGADO", "SEÑADO", formularioMixto("400", "400"))).resolves.toMatchObject({
      success: true, data: { mediosCobro: ["EFECTIVO", "TRANSFERENCIA"] },
    });
  });

  it("rechaza una parte de importe cero antes de abrir la transacción", async () => {
    await expect(actualizarEstadoPagoTurno("turno-1", "PAGADO", "PENDIENTE", formularioMixto("0", "1000"))).resolves.toMatchObject({
      success: false, error: expect.stringContaining("mayor a cero"),
    });
    expect(mocks.transaccion).not.toHaveBeenCalled();
  });

  it.each([undefined, "MERCADO_PAGO"])("rechaza el medio manual %s antes de mutar", async (medio) => {
    await expect(actualizarEstadoPagoTurno("turno-1", "PAGADO", "PENDIENTE", medio)).resolves.toMatchObject({ success: false });
    expect(mocks.transaccion).not.toHaveBeenCalled();
  });

  it("requiere autorización del administrador antes de registrar el cobro", async () => {
    mocks.requerirAdmin.mockResolvedValue(null);
    await expect(actualizarEstadoPagoTurno("turno-1", "PAGADO", "PENDIENTE", "EFECTIVO")).resolves.toEqual({
      success: false, error: "No autorizado",
    });
    expect(mocks.transaccion).not.toHaveBeenCalled();
  });

  it("devuelve un error cuando el turno no existe sin intentar escribir", async () => {
    const { actualizar } = prepararCobro(null);
    await expect(actualizarEstadoPagoTurno("turno-1", "PAGADO", "PENDIENTE", "EFECTIVO")).resolves.toEqual({
      success: false, error: "Turno no encontrado",
    });
    expect(actualizar).not.toHaveBeenCalled();
  });

  it.each([
    { estado: "CANCELADO", estadoPago: "PENDIENTE" },
    { estado: "CONFIRMADO", estadoPago: "PAGADO" },
  ])("protege el turno $estado con pago $estadoPago", async (estadoPersistido) => {
    const { actualizar } = prepararCobro({ ...cobroBase, ...estadoPersistido });
    await expect(actualizarEstadoPagoTurno("turno-1", "SEÑADO", estadoPersistido.estadoPago, "EFECTIVO")).resolves.toMatchObject({
      success: false, data: estadoPersistido,
    });
    expect(actualizar).not.toHaveBeenCalled();
    expect(mocks.registrarEvento).not.toHaveBeenCalled();
  });

  it("rechaza el cobro manual mientras Mercado Pago tiene un intento pendiente", async () => {
    prepararCobro({ ...cobroBase, metodoPago: "MERCADO_PAGO", tipoPago: "SEÑA", mpPreferenceId: "preferencia" });

    await expect(actualizarEstadoPagoTurno("turno-1", "PAGADO", "PENDIENTE", "EFECTIVO")).resolves.toMatchObject({
      success: false, error: expect.stringContaining("Mercado Pago"),
    });
    expect(mocks.registrarEvento).not.toHaveBeenCalled();
  });
});

describe("cobros manuales al editar el turno", () => {
  afterEach(() => vi.clearAllMocks());

  it("valida el medio y envía el elegido a la transacción de edición", async () => {
    mocks.requerirAdmin.mockResolvedValue({ user: { id: "admin-1" } });
    mocks.findUnique.mockResolvedValue(turno);
    mocks.actualizarEnTransaccion.mockResolvedValue({ ok: false, error: "Simulación" });
    const formulario = new FormData();
    formulario.set("id", "turno-1");
    formulario.set("estadoPago", "PAGADO");

    await expect(actualizarTurno({}, formulario)).resolves.toMatchObject({ success: false, error: expect.stringContaining("Elegí") });
    expect(mocks.actualizarEnTransaccion).not.toHaveBeenCalled();

    formulario.set("medioCobroManual", "EFECTIVO");
    await actualizarTurno({}, formulario);
    expect(mocks.actualizarEnTransaccion).toHaveBeenCalledWith(expect.objectContaining({ estadoPago: "PAGADO", medioCobroManual: "EFECTIVO" }));
  });
});

describe("actualizarTurno: avisos con un turno activo", () => {
  afterEach(() => vi.clearAllMocks());

  it.each([
    { resuelto: {}, avisos: [], correo: null },
    { resuelto: { estadoPago: "SEÑADO" }, avisos: [], correo: null },
    { resuelto: { servicioId: "servicio-2" }, avisos: ["ACTUALIZADO"], correo: null },
    { resuelto: { barberoId: "barbero-2" }, avisos: ["ACTUALIZADO", "NUEVO_BARBERO"], correo: null },
    { resuelto: { horarioReservado: new Date("2026-12-10T15:30:00.000Z") }, avisos: ["ACTUALIZADO"], correo: "ACTUALIZADO" },
    {
      resuelto: { estado: "CONFIRMADO", barberoId: "barbero-2", horarioReservado: new Date("2026-12-11T15:00:00.000Z") },
      avisos: ["CONFIRMADO", "NUEVO_BARBERO"], correo: "CONFIRMADO",
    },
  ])("envía $avisos y correo $correo según el cambio $resuelto", async ({ resuelto, avisos, correo }) => {
    const turnoAnterior = { ...turnoCancelado, ...turno };
    const actualizado = { ...turnoAnterior, ...resuelto };
    mocks.findUnique.mockResolvedValue(turnoAnterior);
    mocks.requerirAdmin.mockResolvedValue({ user: { id: "admin-1" } });
    mocks.actualizarEnTransaccion.mockResolvedValue({ ok: true, turno: actualizado, turnoAnterior });
    const formulario = new FormData();
    formulario.set("id", actualizado.id);

    await expect(actualizarTurno({}, formulario)).resolves.toMatchObject({ success: true });
    expect(mocks.enviarTurno).not.toHaveBeenCalled();
    expect(mocks.enviarBarbero).not.toHaveBeenCalled();
    await mocks.after.mock.lastCall?.[0]();

    expect(mocks.enviarPush.mock.calls).toEqual(avisos.map((aviso) => [actualizado, aviso]));
    expect(mocks.enviarTurno.mock.calls).toEqual(correo ? [[actualizado, correo]] : []);
    expect(mocks.enviarBarbero.mock.calls).toEqual(correo === "CONFIRMADO" ? [[actualizado, correo]] : []);
  });
});

describe("confirmarTurno desde el listado", () => {
  afterEach(() => vi.clearAllMocks());

  it("acredita la transferencia y programa el aviso una sola vez aunque se reintente", async () => {
    const horarioReservado = new Date("2099-12-10T15:00:00.000Z");
    const pendiente = {
      ...turnoCancelado,
      estado: "PENDIENTE",
      estadoPago: "EN_ACREDITACION",
      metodoPago: "TRANSFERENCIA",
      tipoPago: "TOTAL",
      precioCongelado: 1000,
      horarioReservado,
      claveSlot: `barbero-1|${horarioReservado.toISOString()}`,
    };
    const confirmado = { ...pendiente, estado: "CONFIRMADO", estadoPago: "PAGADO" };
    mocks.requerirAdmin.mockResolvedValue({ user: { id: "admin-1" } });
    mocks.findUnique.mockResolvedValueOnce(pendiente).mockResolvedValue(confirmado);
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    mocks.transaccion.mockImplementation((operacion) => operacion({
      $queryRaw: vi.fn(),
      turno: { findUnique: vi.fn().mockResolvedValue(pendiente), updateMany },
    }));
    mocks.enviarTurno.mockRejectedValueOnce(new Error("Servicio de correo temporalmente no disponible"));

    await expect(confirmarTurno(pendiente.id)).resolves.toEqual({ success: true });
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { estado: "CONFIRMADO", estadoPago: "PAGADO" },
    }));
    expect(mocks.registrarEvento).toHaveBeenCalledTimes(1);
    expect(mocks.enviarTurno).not.toHaveBeenCalled();
    await mocks.after.mock.lastCall?.[0]();
    expect(mocks.enviarTurno.mock.calls).toEqual([[confirmado, "CONFIRMADO"]]);
    expect(mocks.enviarPush.mock.calls).toEqual([[confirmado, "CONFIRMADO"]]);

    await expect(confirmarTurno(pendiente.id)).resolves.toEqual({ success: true });
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledTimes(1);
  });
});
