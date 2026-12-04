import { cache } from "react";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { moduloVisible } from "@/lib/modulos/consultas";

export const OPCIONES_AVISOS_TURNO = {
  "correo:CREADO:cliente": "Turno registrado · correo al cliente",
  "correo:CREADO:barbero": "Turno registrado · correo al empleado",
  "correo:NUEVA_RESERVA:administrador": "Nueva reserva · correo al administrador",
  "correo:NUEVA_RESERVA:barbero": "Nueva reserva · correo al empleado",
  "correo:CONFIRMADO:cliente": "Confirmación · correo al cliente",
  "correo:CONFIRMADO:barbero": "Confirmación · correo al empleado",
  "correo:ACTUALIZADO:cliente": "Modificación · correo al cliente",
  "correo:CANCELADO:administrador": "Cancelación · correo al administrador",
  "push:NUEVO_BARBERO:barbero": "Nueva asignación · push al empleado",
  "push:CONFIRMADO:cliente": "Confirmación · push al cliente",
  "push:ACTUALIZADO:cliente": "Modificación · push al cliente",
  "push:CANCELADO:cliente": "Cancelación · push al cliente",
  "push:RECORDATORIO:cliente": "Recordatorio · push al cliente",
} as const;

export const esquemaAvisosDesactivados = z.array(z.string().refine((valor) => Object.hasOwn(OPCIONES_AVISOS_TURNO, valor)))
  .max(Object.keys(OPCIONES_AVISOS_TURNO).length);

export const obtenerAvisosDesactivados = cache(async () => {
  const ajustes = await prisma.ajustes_notificaciones_turnos.findUnique({ where: { id: 1 }, select: { desactivadas: true } });
  return new Set(ajustes ? esquemaAvisosDesactivados.parse(ajustes.desactivadas) : []);
});

export async function permiteAvisoTurno(canal: "push" | "correo", evento: string, destinatario: string): Promise<boolean> {
  if (canal === "correo" && evento === "CANCELADO" && (destinatario === "cliente" || destinatario === "barbero")) return true;
  const clave = `${canal}:${evento}:${destinatario}`;
  if (!Object.hasOwn(OPCIONES_AVISOS_TURNO, clave)) return false;
  try {
    return await moduloVisible("NOTIFICACIONES_TURNOS") && !(await obtenerAvisosDesactivados()).has(clave);
  } catch {
    return false;
  }
}
