import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ID_CONFIGURACION_MP, URL_TOKEN_MP } from "./constantes";

const ANTICIPACION_MS = 5 * 60_000;
const esquemaRenovacion = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().int().positive().max(365 * 24 * 60 * 60),
  user_id: z.number().int().positive().optional(),
});

export function requiereRenovacion(expiraEn: Date | null): boolean {
  return expiraEn !== null && expiraEn.getTime() <= Date.now() + ANTICIPACION_MS;
}

export async function refrescarTokenMP(): Promise<string> {
  return prisma.$transaction(async (tx) => {
    // Mercado Pago rota el refresh token. La fila serializa la renovación
    // incluso cuando webhook, cron y checkout corren en instancias distintas.
    await tx.$queryRaw`SELECT id FROM configuracion_mercadopago WHERE id = ${ID_CONFIGURACION_MP} FOR UPDATE`;
    const configuracion = await tx.configuracion_mercadopago.findUnique({ where: { id: ID_CONFIGURACION_MP } });
    if (!configuracion?.conectado) throw new Error("No hay una cuenta de Mercado Pago conectada");
    if (!requiereRenovacion(configuracion.expiraEn)) return configuracion.accessToken;

    const client_id = process.env.MP_CLIENT_ID;
    const client_secret = process.env.MP_CLIENT_SECRET;
    if (!client_id || !client_secret || !configuracion.refreshToken) {
      throw new Error("La cuenta de Mercado Pago requiere renovar su conexión");
    }
    const respuesta = await fetch(URL_TOKEN_MP, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id, client_secret, grant_type: "refresh_token", refresh_token: configuracion.refreshToken,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!respuesta.ok) {
      console.warn("Mercado Pago: renovación OAuth rechazada", { status: respuesta.status });
      throw new Error("No se pudo renovar la conexión con Mercado Pago");
    }

    const token = esquemaRenovacion.parse(await respuesta.json());
    if (configuracion.mpUserId && token.user_id && configuracion.mpUserId !== String(token.user_id)) {
      throw new Error("La cuenta de Mercado Pago renovada no coincide");
    }
    await tx.configuracion_mercadopago.update({
      where: { id: configuracion.id },
      data: {
        accessToken: token.access_token,
        refreshToken: token.refresh_token,
        expiraEn: new Date(Date.now() + token.expires_in * 1000),
      },
    });
    return token.access_token;
  }, { timeout: 10_000 });
}
