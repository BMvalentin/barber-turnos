import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PagoStatusPage from "@/app/pago/status/page";
import PagoSuccessPage from "@/app/pago/success/page";
import { confirmarPagoTurno } from "@/actions/mercadopago/confirmar-pago.actions";
import { crearPreferenciaPago } from "@/actions/mercadopago/crear-preferencia.actions";
import { POST } from "./route";
import { registrarAcreditacionMP, registrarReversionMP } from "@/lib/finanzas/eventos-turno";

const dobles = vi.hoisted(() => ({
  after: vi.fn<(tarea: () => Promise<void>) => void>(),
  buscarTurno: vi.fn(),
  buscarPago: vi.fn(),
  buscarPagos: vi.fn(),
  crearPreferencia: vi.fn(),
  actualizarTurno: vi.fn(),
  enviarAlCliente: vi.fn(),
  enviarAlBarbero: vi.fn(),
  enviarPush: vi.fn(),
  revalidar: vi.fn(),
  propietarioOAdmin: vi.fn(),
  sesion: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  after: dobles.after,
}));
vi.mock("mercadopago", () => ({
  Payment: class { get = dobles.buscarPago; search = dobles.buscarPagos; },
  Preference: class { create = dobles.crearPreferencia; },
}));
vi.mock("@/lib/mercadopago/obtener-cliente", () => ({
  obtenerClienteMP: async () => ({ accessToken: "TEST-sintetico" }),
}));
vi.mock("@/lib/finanzas/eventos-turno", () => ({ registrarAcreditacionMP: vi.fn(), registrarReversionMP: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    turno: { findUnique: dobles.buscarTurno, updateMany: dobles.actualizarTurno },
    $transaction: (operacion: (tx: { turno: object; $queryRaw: () => Promise<unknown[]> }) => unknown) =>
      operacion({ turno: { findUnique: dobles.buscarTurno, updateMany: dobles.actualizarTurno }, $queryRaw: async () => [] }),
  },
}));
vi.mock("@/lib/revalidar/revalidar-cache-turno", () => ({ revalidarCacheTurno: dobles.revalidar }));
vi.mock("@/lib/email/enviar-email-turno-seguro", () => ({ enviarEmailTurnoSeguro: dobles.enviarAlCliente }));
vi.mock("@/lib/email/enviar-email-turno-barbero-seguro", () => ({ enviarEmailTurnoBarberoSeguro: dobles.enviarAlBarbero }));
vi.mock("@/lib/notificaciones/enviar-aviso-push-turno", () => ({ enviarAvisoPushTurno: dobles.enviarPush }));
vi.mock("@/lib/seguridad/requerir-sesion", () => ({ requerirSesion: dobles.sesion }));
vi.mock("@/lib/seguridad/requerir-propietario", () => ({ requerirPropietarioOAdmin: dobles.propietarioOAdmin }));
vi.mock("@/lib/modulos/consultas", () => ({ requerirModulo: vi.fn() }));
vi.mock("@/lib/obtener-config-cacheada", () => ({ obtenerConfigCacheada: vi.fn() }));

const secreto = "secreto-sintetico";
const pago = {
  id: 123, status: "approved", currency_id: "ARS", external_reference: "turno-1",
  transaction_amount: 200, metadata: { tipo_pago: "SEÑA" },
};
const horarioReservado = new Date("2099-03-20T14:00:00.000Z");
const turnoInicial = {
  id: pago.external_reference,
  userId: "cliente-1",
  barberoId: "barbero-1",
  estado: "PENDIENTE",
  estadoPago: "PENDIENTE",
  tipoPago: "SEÑA",
  metodoPago: "MERCADO_PAGO",
  mpPaymentId: null as string | null,
  mpPreferenceId: "preferencia-test",
  updatedAt: new Date("2026-04-01T17:00:00Z"),
  claveSlot: `barbero-1|${horarioReservado.toISOString()}` as string | null,
  horarioReservado,
  precioCongelado: 1000,
  seniaCongelada: 200,
  user: { name: "Cliente de prueba" },
  servicio: { nombre: "Corte" },
  barbero: { nombre: "Barbero de prueba" },
};
const sesion = { user: { id: turnoInicial.userId } };
type Turno = typeof turnoInicial;

function diferir<T>() {
  let resolver!: (valor: T) => void;
  const promesa = new Promise<T>((resolve) => { resolver = resolve; });
  return { promesa, resolver };
}

function notificacion({
  segundos = false, firmaInvalida = false, id = pago.id, idEnCuerpo = id,
  demoraMs = 0, conCuerpo = true, idEnUrl = id,
}: {
  segundos?: boolean;
  firmaInvalida?: boolean;
  id?: number;
  idEnCuerpo?: number;
  demoraMs?: number;
  conCuerpo?: boolean;
  idEnUrl?: number;
} = {}) {
  const requestId = "notificacion-prueba";
  const ahora = Date.now() - demoraMs;
  const ts = String(segundos ? Math.floor(ahora / 1000) : ahora);
  const firma = createHmac("sha256", firmaInvalida ? "distinto" : secreto)
    .update(`id:${id};request-id:${requestId};ts:${ts};`)
    .digest("hex");
  return new NextRequest(`http://localhost/api/mercadopago/webhook?data.id=${idEnUrl}&type=payment`, {
    method: "POST",
    headers: { "x-signature": `ts=${ts},v1=${firma}`, "x-request-id": requestId, "content-type": "application/json" },
    body: conCuerpo ? JSON.stringify({ type: "payment", data: { id: String(idEnCuerpo) }, id: 1 }) : undefined,
  });
}

const retorno = (paymentId = String(pago.id)) => ({
  searchParams: Promise.resolve({ turnoId: turnoInicial.id, payment_id: paymentId, status: "approved" }),
});

describe("retorno y webhook de Mercado Pago", () => {
  let turno: Turno;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("MP_WEBHOOK_SECRET", secreto);
    vi.stubGlobal("React", React);
    turno = { ...turnoInicial };
    dobles.sesion.mockResolvedValue(sesion);
    dobles.propietarioOAdmin.mockResolvedValue(sesion);
    dobles.buscarPago.mockResolvedValue(pago);
    dobles.buscarTurno.mockImplementation(async ({ where }: { where: { id: string } }) =>
      where.id === turno.id ? { ...turno } : null);
    dobles.actualizarTurno.mockImplementation(async ({ where, data }: {
      where: { id: string; estado?: string | { in: string[] }; mpPaymentId?: string;
        OR?: { estado?: string | { in: string[] }; estadoPago?: { in: string[] } }[] };

      data: Partial<Turno>;
    }) => {
      const aceptaEstado = (filtro?: string | { in: string[] }) =>
        filtro === undefined || (typeof filtro === "string" ? filtro === turno.estado : filtro.in.includes(turno.estado));
      if (where.id !== turno.id || !aceptaEstado(where.estado) ||
          (where.estado === undefined && where.OR?.length && !where.OR.some(({ estado, estadoPago }) => aceptaEstado(estado) && (!estadoPago || estadoPago.in.includes(turno.estadoPago)))) ||
          (where.mpPaymentId !== undefined && where.mpPaymentId !== turno.mpPaymentId)) {
        return { count: 0 };
      }
      turno = { ...turno, ...data };
      return { count: 1 };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("consulta Mercado Pago una vez entre el webhook y las dos páginas de retorno", async () => {
    const consulta = diferir<typeof pago>();
    const inicioConsulta = diferir<void>();
    dobles.buscarPago.mockImplementationOnce(() => {
      inicioConsulta.resolver();
      return consulta.promesa;
    });
    const webhook = POST(notificacion({ segundos: true }));
    await inicioConsulta.promesa;

    try {
      expect(renderToStaticMarkup(await PagoSuccessPage(retorno()))).toContain("Pago en revisión");
      expect(renderToStaticMarkup(await PagoStatusPage(retorno()))).toContain("Actualizar estado");
      expect(dobles.buscarPago).toHaveBeenCalledTimes(1);
      expect(dobles.buscarPago).toHaveBeenCalledWith(expect.objectContaining({ id: String(pago.id) }));
      expect(dobles.actualizarTurno).not.toHaveBeenCalled();
    } finally {
      consulta.resolver(pago);
    }

    expect((await webhook).status).toBe(200);
    expect(turno).toMatchObject({ estado: "CONFIRMADO", estadoPago: "SEÑADO", mpPaymentId: String(pago.id) });
    expect(renderToStaticMarkup(await PagoSuccessPage(retorno()))).toContain("¡Seña pagada!");
    expect(renderToStaticMarkup(await PagoStatusPage(retorno("456")))).toContain("Pago en revisión");
    expect(dobles.buscarPago).toHaveBeenCalledTimes(1);

    const reintentos = await Promise.all([POST(notificacion()), POST(notificacion())]);
    expect(reintentos.map((respuesta) => respuesta.status)).toEqual([200, 200]);
    expect(dobles.actualizarTurno).toHaveBeenCalledTimes(1);
    expect(dobles.after).toHaveBeenCalledTimes(1);
    await dobles.after.mock.lastCall?.[0]();
    const aviso = [expect.objectContaining({ estado: "CONFIRMADO" }), "CONFIRMADO"];
    expect(dobles.enviarAlCliente.mock.calls).toEqual([aviso]);
    expect(dobles.enviarAlBarbero.mock.calls).toEqual([aviso]);
    expect(dobles.enviarPush.mock.calls).toEqual([aviso]);
  });

  it("envía avisos una vez cuando dos webhooks leen el turno como pendiente", async () => {
    const lecturas = diferir<void>();
    const leerTurnoPendiente = async () => {
      const copia = { ...turno };
      await lecturas.promesa;
      return copia;
    };
    dobles.buscarTurno.mockImplementationOnce(leerTurnoPendiente).mockImplementationOnce(() => {
      const copia = leerTurnoPendiente();
      lecturas.resolver();
      return copia;
    });

    const respuestas = await Promise.all([POST(notificacion()), POST(notificacion())]);

    expect(respuestas.map((respuesta) => respuesta.status)).toEqual([200, 200]);
    expect(turno.estado).toBe("CONFIRMADO");
    expect(dobles.actualizarTurno).toHaveBeenCalledTimes(2);
    expect(dobles.revalidar).toHaveBeenCalledTimes(1);
    expect(dobles.after).toHaveBeenCalledTimes(1);
    await dobles.after.mock.lastCall?.[0]();
    expect(dobles.enviarAlCliente).toHaveBeenCalledTimes(1);
    expect(dobles.enviarAlBarbero).toHaveBeenCalledTimes(1);
    expect(dobles.enviarPush).toHaveBeenCalledTimes(1);
  });

  it("procesa acreditación y devolución posteriores del mismo pago", async () => {
    dobles.buscarPago.mockResolvedValueOnce({ ...pago, status: "pending" });
    expect((await POST(notificacion())).status).toBe(200);
    expect(renderToStaticMarkup(await PagoStatusPage(retorno()))).toContain("Pago pendiente");
    expect(dobles.after).not.toHaveBeenCalled();

    expect((await POST(notificacion())).status).toBe(200);
    expect(renderToStaticMarkup(await PagoStatusPage(retorno()))).toContain("¡Seña pagada!");

    dobles.buscarPago.mockResolvedValueOnce({ ...pago, status: "refunded" });
    expect((await POST(notificacion())).status).toBe(200);
    expect(turno).toMatchObject({ estado: "CANCELADO", estadoPago: "CANCELADO", claveSlot: null });
    expect(renderToStaticMarkup(await PagoStatusPage(retorno()))).toContain("Pago no acreditado");
    expect(dobles.after).toHaveBeenCalledTimes(1);
  });

  it("separa la comisión del proveedor y registra una devolución parcial sin cancelar el turno", async () => {
    dobles.buscarPago.mockResolvedValueOnce({
      ...pago, transaction_amount_refunded: 30, fee_details: [
        { type: "mercadopago_fee", fee_payer: "collector", amount: 13.21 },
        { type: "financing_fee", fee_payer: "payer", amount: 40 },
      ],
    });
    expect((await POST(notificacion())).status).toBe(200);
    expect(turno.estado).toBe("CONFIRMADO");
    expect(registrarAcreditacionMP).toHaveBeenCalledWith(expect.anything(), turno.id, "123", 200, BigInt(1321));
    expect(registrarReversionMP).toHaveBeenCalledWith(expect.anything(), turno.id, "123", "refunded", 30);
  });

  it("rechaza una notificación sin firma válida y oculta el turno a otra cuenta", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await POST(notificacion({ firmaInvalida: true }))).status).toBe(401);
    dobles.propietarioOAdmin.mockResolvedValue(null);
    expect(renderToStaticMarkup(await PagoSuccessPage(retorno()))).toContain("Error en la solicitud");
    await expect(confirmarPagoTurno(turno.id, String(pago.id))).resolves.toMatchObject({ success: false });
    expect(dobles.buscarPago).not.toHaveBeenCalled();
    expect(dobles.actualizarTurno).not.toHaveBeenCalled();
    expect(dobles.after).not.toHaveBeenCalled();
  });

  it("verifica el monto de Mercado Pago y admite reintentos ante un fallo de la API", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    dobles.buscarPago.mockResolvedValueOnce({ ...pago, transaction_amount: 100 });
    dobles.buscarPago.mockRejectedValueOnce(new Error("API fuera de servicio"));

    expect((await POST(notificacion())).status).toBe(400);
    expect((await POST(notificacion())).status).toBe(503);
    expect(turno.estado).toBe("PENDIENTE");
    expect(dobles.after).not.toHaveBeenCalled();

    expect((await POST(notificacion())).status).toBe(200);
    expect(turno.estado).toBe("CONFIRMADO");
    expect(dobles.after).toHaveBeenCalledTimes(1);
  });

  it("usa el ID firmado de la URL y admite una reentrega tardía sin cuerpo", async () => {
    expect((await POST(notificacion({ idEnCuerpo: 456 }))).status).toBe(200);
    expect((await POST(notificacion({ conCuerpo: false, demoraMs: 15 * 60_000 }))).status).toBe(200);
    expect(dobles.buscarPago.mock.calls.map(([consulta]) => consulta.id)).toEqual(["123", "123"]);
    expect(dobles.after).toHaveBeenCalledTimes(1);
  });

  it("rechaza un ID en la URL que no coincide con la firma", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await POST(notificacion({ idEnUrl: 456 }))).status).toBe(401);
    expect(dobles.buscarPago).not.toHaveBeenCalled();
  });

  it("recupera por referencia una seña aprobada cuando no llegó el webhook", async () => {
    // El último checkout era por el total. Mercado Pago aprobó la seña anterior.
    turno.tipoPago = "TOTAL";
    dobles.buscarPagos.mockResolvedValue({ paging: { total: 1 }, results: [pago] });
    expect(await confirmarPagoTurno(turno.id)).toMatchObject({ success: true });
    expect(dobles.buscarPagos).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({ external_reference: turno.id }),
    }));
    expect(turno).toMatchObject({ estado: "CONFIRMADO", estadoPago: "SEÑADO", tipoPago: "SEÑA" });
    expect(dobles.after).toHaveBeenCalledTimes(1);
  });

  it("permite verificar el retorno con el ID y rechaza un pago de otra reserva", async () => {
    dobles.buscarPago.mockResolvedValueOnce({ ...pago, external_reference: "otro-turno" });
    await expect(confirmarPagoTurno(turno.id, String(pago.id))).resolves.toMatchObject({ success: false });
    expect(dobles.actualizarTurno).not.toHaveBeenCalled();
    await expect(confirmarPagoTurno(turno.id, String(pago.id))).resolves.toMatchObject({ success: true });
    expect(dobles.buscarPagos).not.toHaveBeenCalled();
    expect(turno.estado).toBe("CONFIRMADO");
  });

  it("libera el estado de acreditación cuando Mercado Pago informa canceled", async () => {
    dobles.buscarPago.mockResolvedValueOnce({ ...pago, status: "pending" });
    await POST(notificacion());
    dobles.buscarPago.mockResolvedValueOnce({ ...pago, status: "canceled" });
    await POST(notificacion());
    expect(turno).toMatchObject({ estado: "PENDIENTE", estadoPago: "CANCELADO" });
  });

  it("concilia una seña existente al intentar abrir otro checkout", async () => {
    dobles.buscarPagos.mockResolvedValue({ paging: { total: 1 }, results: [pago] });
    expect(await crearPreferenciaPago(turno.id, "SEÑA")).toMatchObject({ success: false });
    expect(dobles.crearPreferencia).not.toHaveBeenCalled();
    expect(turno.estado).toBe("CONFIRMADO");
  });

  it("persiste el checkout solo si la reserva sigue igual tras crear la preferencia", async () => {
    dobles.buscarPagos.mockResolvedValue({ paging: { total: 0 }, results: [] });
    dobles.crearPreferencia.mockResolvedValue({ id: "preferencia-2", init_point: "https://www.mercadopago.com.ar/checkout" });
    dobles.actualizarTurno.mockResolvedValueOnce({ count: 0 });
    expect(await crearPreferenciaPago(turno.id, "SEÑA")).toMatchObject({ success: false });
    expect(dobles.actualizarTurno).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ updatedAt: turno.updatedAt, claveSlot: turno.claveSlot, estado: "PENDIENTE" }),
    }));
  });
});
