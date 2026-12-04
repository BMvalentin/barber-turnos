"use server";

import { ModuloNoDisponibleError, requerirModulo } from "@/lib/modulos/consultas";
import { prisma } from "@/lib/prisma";
import { registerSchema } from "@/lib/zod";
import bcrypt from "bcryptjs";
import { crearLimitadorDeIntentos, MENSAJE_BLOQUEO } from "@/lib/seguridad/limitador-intentos";
import { obtenerIp } from "@/lib/seguridad/obtener-ip";
import { crearTokenVerificacion } from "@/lib/crear-token-verificacion";
import { construirUrlVerificacion } from "@/lib/construir-url-verificacion";
import { obtenerUrlApp } from "@/lib/obtener-url-app";
import { sendVerificacionEmail } from "@/lib/email-verificacion";
import { registrarConsentimientosEnTransaccion } from "@/lib/legal/registrar-consentimiento";
import { leerIntencionConsentimiento } from "@/lib/legal/intencion-cookies";
import type { ActionState } from "@/types/action-state";

const MAX_REGISTROS_POR_IP = 5;

const limitadorDeIntentos = crearLimitadorDeIntentos();

export const registerAction = async (prevState: ActionState, formData: FormData): Promise<ActionState> => {
  const consentimiento = await leerIntencionConsentimiento();
  if (!consentimiento) {
    return { error: "Aceptá los Términos y Condiciones y la Política de Privacidad antes de crear tu cuenta." };
  }

  const data = Object.fromEntries(formData);
  const validated = registerSchema.safeParse(data);
  if (!validated.success) return { error: "Datos inválidos. Revisa los campos." };
  const { email, password, name } = validated.data;
  const clave = `registro:${email.toLowerCase()}`;
  const ip = await obtenerIp();
  const claveIp = `registro:ip:${ip}`;
  if (limitadorDeIntentos.estaBloqueado(clave) || limitadorDeIntentos.estaBloqueado(claveIp)) return { error: MENSAJE_BLOQUEO };
  try {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      for (const k of [clave, claveIp]) limitadorDeIntentos.registrarIntento(k, MAX_REGISTROS_POR_IP);
      // No revelar si una dirección ya tiene una cuenta.
      return { success: true, email };
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    await prisma.$transaction(async (tx) => {
      await requerirModulo("RESERVAS_ONLINE", tx);
      const usuario = await tx.user.create({
        data: { email, name, password: hashedPassword, role: "USER" },
      });
      // El consentimiento se registra en la misma transacción para no dejar
      // aceptaciones asociadas a una cuenta inexistente.
      await registrarConsentimientosEnTransaccion(tx, {
        userId: usuario.id,
        metodo: "credentials",
        aceptadas: consentimiento.aceptadas,
      });
    });
    // Se resuelve antes de generar el token para no crear un token que no
    // pueda enviarse por un enlace válido.
    const urlBase = obtenerUrlApp();
    const token = await crearTokenVerificacion(email);
    let aviso: string | undefined;
    if (token) {
      const enviado = await sendVerificacionEmail(email, name, construirUrlVerificacion(token, urlBase));
      if (!enviado.success) {
        aviso = "No pudimos enviar el email. Usá el botón de reenviar.";
      }
    }
    for (const k of [clave, claveIp]) limitadorDeIntentos.limpiarIntentos(k);
    return { success: true, email, aviso };
  } catch (error) {
    if (error instanceof ModuloNoDisponibleError) return { error: "El registro público está deshabilitado." };
    console.error("Error en el registro de usuario:", error instanceof Error ? error.name : "desconocido");
    return { error: "No se pudo completar el registro. Intentá de nuevo." };
  }
};
