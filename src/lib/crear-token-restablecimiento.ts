import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { hashearTokenVerificacion } from "@/lib/seguridad/hashear-token-verificacion";
import { identificadorTokenRestablecimiento } from "@/lib/seguridad/prefijo-token-restablecimiento";

const DURACION_TOKEN_MS = 30 * 60 * 1000;

/**
 * Genera y guarda un token de restablecimiento de contraseña para el usuario.
 * Devuelve el token en texto plano (para enviarlo por correo) o `null` si el
 * usuario no existe. En la base solo se almacena su hash SHA-256.
 */
export async function crearTokenRestablecimiento(userId: string): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    // Comparte el bloqueo con la revocación del acceso de plataforma.
    await tx.$queryRaw`SELECT id FROM \`user\` WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, versionAccesoPlataforma: true },
    });
    if (!user || (user.role === "DESARROLLADOR" && !user.versionAccesoPlataforma)) return null;

    const identifier = identificadorTokenRestablecimiento(user.email);
    const tokenPlano = randomBytes(32).toString("hex");
    const token = hashearTokenVerificacion(tokenPlano);
    // Solo invalida restablecimientos previos del mismo usuario: no toca los
    // tokens de verificación de email, que usan otro identificador.
    await tx.verificacion_usuario.deleteMany({ where: { identifier } });
    await tx.verificacion_usuario.create({
      data: {
        identifier,
        token,
        expires: new Date(Date.now() + DURACION_TOKEN_MS),
        userId: user.id,
      },
    });
    return tokenPlano;
  });
}
