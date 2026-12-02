// src/app/api/cron/expirar-turnos/route.ts

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { revalidateTag } from "next/cache";
import { conciliarTurnosVencidos } from "@/lib/mercadopago/conciliar-turnos-vencidos";
import {
  ESTADOS_PAGO_EXPIRABLES,
  ESTADOS_TURNO,
  EXPIRACION_TURNO_PENDIENTE_MS,
} from "@/lib/constants";

export const runtime = "nodejs";
export const maxDuration = 60;

function obtenerSecretoRecibido(req: NextRequest): string {
  const autorizacion = req.headers.get("authorization") ?? "";
  if (autorizacion.startsWith("Bearer ")) {
    return autorizacion.slice("Bearer ".length);
  }
  return req.headers.get("x-cron-secret") ?? "";
}

function esSecretoCronValido(req: NextRequest): boolean {
  const secretoConfigurado = process.env.CRON_SECRET;
  if (!secretoConfigurado) return false;

  const esperado = Buffer.from(secretoConfigurado);
  const recibido = Buffer.from(obtenerSecretoRecibido(req));
  return esperado.length === recibido.length && crypto.timingSafeEqual(esperado, recibido);
}

export async function GET(req: NextRequest) {
  if (!esSecretoCronValido(req)) {
    return NextResponse.json(
      { error: "No autorizado" },
      { status: 401 },
    );
  }

  try {
    const inicio = Date.now();
    // Limpiar locks de slots expirados
    await prisma.slotLock.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });

    // Límite: reservas temporales sin pago creadas hace más de la ventana de expiración.
    // (Se alinea con la vigencia de la preferencia de Mercado Pago.)
    const limite = new Date(inicio - EXPIRACION_TURNO_PENDIENTE_MS);

    // Los turnos con un checkout registrado requieren una consulta a Mercado Pago.
    const resultado = await prisma.turno.updateMany({
      where: {
        estado: ESTADOS_TURNO[0],
        estadoPago: { in: [...ESTADOS_PAGO_EXPIRABLES] },
        createdAt: {
          lte: limite,
        },
        mpPreferenceId: null,
        mpPaymentId: null,
      },
      data: {
        estado: ESTADOS_TURNO[3],
        estadoPago: "RECHAZADO",
        claveSlot: null,
      },
    });
    if (resultado.count > 0) revalidateTag("turnos-global");

    // El margen adicional cubre demoras de indexación al vencer una preferencia.
    const limiteCheckout = new Date(limite.getTime() - 5 * 60_000);
    const conciliacion = await conciliarTurnosVencidos(limiteCheckout, inicio + 35_000);
    const expirados = resultado.count + conciliacion.expirados;
    const ok = conciliacion.completo && conciliacion.fallos === 0;
    if (!ok) {
      console.warn("[CRON] Conciliación de Mercado Pago incompleta", {
        fallos: conciliacion.fallos,
        recorridoCompleto: conciliacion.completo,
      });
    }

    return NextResponse.json({
      ok,
      mensaje: `Se cancelaron ${expirados} turno(s) pendientes`,
      expirados,
      fallosConciliacion: conciliacion.fallos,
      ejecutadoEn: new Date().toISOString(),
    }, { status: ok ? 200 : 503 });
  } catch (error) {
    console.error(
      "[CRON] Error:",
      error instanceof Error ? error.name : "Error desconocido"
    );

    return NextResponse.json(
      {
        ok: false,
        error: "Error interno al expirar turnos",
      },
      { status: 500 }
    );
  }
}
