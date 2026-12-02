import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Payment } from "mercadopago";
import { z } from "zod";
import { obtenerClienteMP } from "@/lib/mercadopago/obtener-cliente";
import { esquemaIdPago, procesarPagoTurno } from "@/lib/mercadopago/procesar-pago-turno";

export const runtime = "nodejs";
export const maxDuration = 20;
const esquemaEvento = z.object({ type: z.string().min(1) });

function firmaValida(req: NextRequest, paymentId: string, secreto: string): boolean {
  const firma = req.headers.get("x-signature") ?? "";
  const partes = new Map<string, string>();
  for (const seccion of firma.split(",")) {
    const [clave, valor] = seccion.split("=");
    if (clave && valor) partes.set(clave.trim(), valor.trim());
  }

  const ts = partes.get("ts") ?? "";
  const v1 = partes.get("v1") ?? "";
  const requestId = req.headers.get("x-request-id");
  if (!/^(?:\d{10}|\d{13})$/.test(ts) || !/^[\da-f]{64}$/i.test(v1) || !requestId) return false;

  // Una reentrega puede ser tardía. La firma identifica el recurso y la API
  // aporta el estado vigente del pago antes de cualquier cambio idempotente.
  const tsMs = Number(ts) * (ts.length === 10 ? 1000 : 1);
  if (tsMs > Date.now() + 5 * 60_000) return false;

  const manifiesto = `id:${paymentId};request-id:${requestId};ts:${ts};`;
  const esperado = createHmac("sha256", secreto).update(manifiesto).digest();
  return timingSafeEqual(esperado, Buffer.from(v1, "hex"));
}

export async function POST(req: NextRequest) {
  const parametros = req.nextUrl.searchParams;
  let tipo = parametros.get("type") ?? parametros.get("topic");
  if (!tipo) {
    const evento = esquemaEvento.safeParse(await req.json().catch(() => null));
    if (!evento.success) return NextResponse.json({ error: "Notificación inválida" }, { status: 400 });
    tipo = evento.data.type;
  }
  if (tipo !== "payment") return NextResponse.json({ received: true });

  // Checkout Pro firma data.id de la URL. El ID del cuerpo identifica el evento
  // en algunos formatos y nunca se usa para consultar el recurso.
  const ids = parametros.getAll("data.id");
  const id = esquemaIdPago.safeParse(ids.length === 1 ? ids[0] : undefined);
  if (!id.success) return NextResponse.json({ error: "ID de pago inválido" }, { status: 400 });

  const secreto = process.env.MP_WEBHOOK_SECRET;
  if (!secreto) {
    console.error("Mercado Pago: falta configurar la firma del webhook");
    return NextResponse.json({ error: "Webhook no disponible" }, { status: 503 });
  }
  if (!firmaValida(req, id.data, secreto)) {
    console.warn("Mercado Pago: firma de webhook inválida");
    return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
  }

  try {
    const resultado = await procesarPagoTurno(new Payment(await obtenerClienteMP()), id.data);
    if (!resultado.ok) {
      console.warn("Mercado Pago: pago verificado sin aplicar al turno", resultado.error);
      return NextResponse.json({ error: "No se pudo aplicar el pago" }, { status: resultado.reintentar ? 503 : 400 });
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Mercado Pago: falló la consulta o persistencia del webhook",
      error instanceof Error ? error.name : "Error desconocido");
    return NextResponse.json({ error: "No se pudo procesar la notificación" }, { status: 503 });
  }
}

export async function GET() {
  return NextResponse.json({ status: "MP Webhook activo" });
}
