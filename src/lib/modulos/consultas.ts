import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../generated/prisma/client";
import { IDS_MODULOS, type IdModulo } from "./catalogo";
import { esquemaCambiosAuditados, ID_CONFIGURACION_MODULOS, validarEstadosGuardados } from "./configuracion";

async function leerConfiguracionModular() {
  const fila = await prisma.configuracion_modulos.findUnique({
    where: { id: ID_CONFIGURACION_MODULOS },
    select: { estados: true, revision: true, modificadaEn: true, actorId: true },
  });
  if (!fila) return { estado: "no-inicializada" } as const;
  return { ...fila, estado: "inicializada", estados: validarEstadosGuardados(fila.estados) } as const;
}

// Comparte una sola lectura por render. Las solicitudes nuevas siempre consultan la base.
export const obtenerModulos = cache(leerConfiguracionModular);

export async function moduloVisible(id: IdModulo): Promise<boolean> {
  const configuracion = await obtenerModulos();
  return configuracion.estado === "inicializada" && configuracion.estados[id];
}

export class ModuloNoDisponibleError extends Error {
  constructor(public readonly causa: "no-inicializada" | "deshabilitado") {
    super(causa === "no-inicializada" ? "La configuración modular todavía no está inicializada." : "El módulo está deshabilitado.");
    this.name = "ModuloNoDisponibleError";
  }
}

export async function obtenerModulosHabilitados(): Promise<IdModulo[]> {
  const configuracion = await obtenerModulos();
  if (configuracion.estado === "no-inicializada") throw new ModuloNoDisponibleError("no-inicializada");
  return IDS_MODULOS.filter((id) => configuracion.estados[id]);
}

export async function estaModuloHabilitado(id: IdModulo): Promise<boolean> {
  const configuracion = await obtenerModulos();
  if (configuracion.estado === "no-inicializada") throw new ModuloNoDisponibleError("no-inicializada");
  return configuracion.estados[id];
}

/** Comprueba altas nuevas. Para mutaciones sensibles, usar la misma transacción que hará la escritura de dominio. */
export async function requerirModulo(id: IdModulo, transaccion?: Prisma.TransactionClient): Promise<void> {
  if (transaccion) {
    // Una lectura con bloqueo compartido ve la configuración vigente y serializa el alta con el apagado.
    // Los cierres de operaciones previas deben tener una autorización propia de su dominio.
    const [fila] = await transaccion.$queryRaw<{ estados: unknown }[]>`
      SELECT estados FROM configuracion_modulos WHERE id = ${ID_CONFIGURACION_MODULOS} LOCK IN SHARE MODE
    `;
    if (!fila) throw new ModuloNoDisponibleError("no-inicializada");
    const estados = validarEstadosGuardados(fila.estados);
    if (!estados[id]) throw new ModuloNoDisponibleError("deshabilitado");
    return;
  }

  const configuracion = await leerConfiguracionModular();
  if (configuracion.estado === "no-inicializada") throw new ModuloNoDisponibleError("no-inicializada");
  if (!configuracion.estados[id]) throw new ModuloNoDisponibleError("deshabilitado");
}

export async function obtenerHistorialModular(antes?: number) {
  const limite = 10;
  const filas = await prisma.auditoria_configuracion_modulos.findMany({
    where: antes === undefined ? undefined : { revision: { lt: antes } },
    orderBy: { revision: "desc" },
    take: limite + 1,
  });
  const eventos = filas.slice(0, limite).map((fila) => ({ ...fila, cambios: esquemaCambiosAuditados.parse(fila.cambios) }));
  return { eventos, siguiente: filas.length > limite ? eventos.at(-1)?.revision : undefined };
}
