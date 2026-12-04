"use server";

import { requerirModulo } from "@/lib/modulos/consultas";
import { uploadToCloudinary } from "@/lib/cloudinary-uploader/subir-uno";
import { LIMITE_IMAGEN_CONFIGURACION_BYTES } from "@/lib/imagenes/limites-imagen-configuracion";
import { exigirAdmin } from "@/lib/seguridad/exigir-admin";
import { validarArchivoImagen } from "@/lib/validar-imagen";

// Sube una imagen de branding (logo, favicon, fondo del home) a Cloudinary
async function uploadConfigImageBase(
  file: File,
  campo: "logo" | "favicon" | "backgroundImage"
): Promise<{ success: boolean; url?: string; error?: string }> {
  if (!(file instanceof File) || file.size === 0) {
    return { success: false, error: "No se recibió ningún archivo." };
  }

  if (campo !== "logo") {
    if (campo !== "favicon" && campo !== "backgroundImage") return { success: false, error: "Campo de imagen inválido." };
    try { await requerirModulo("RESERVAS_ONLINE"); } catch { return { success: false, error: "El sitio público está deshabilitado." }; }
  }

  const validacion = await validarArchivoImagen(file, {
    tamanoMaximoBytes: LIMITE_IMAGEN_CONFIGURACION_BYTES,
  });

  if (!validacion.ok) {
    return { success: false, error: validacion.error };
  }

  const result = await uploadToCloudinary({
    file,
    folder: "barberia/config",
    resourceType: "image",
  });

  if (!result.success) {
    return {
      success: false,
      error: "No se pudo subir la imagen. Intentalo de nuevo.",
    };
  }

  return { success: true, url: result.url };
}

export const uploadConfigImage = exigirAdmin(uploadConfigImageBase);
