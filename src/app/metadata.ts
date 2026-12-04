import type { Metadata } from "next";
import { obtenerConfigCacheada } from "@/lib/obtener-config-cacheada";
import { moduloVisible } from "@/lib/modulos/consultas";

const TITULO_POR_DEFECTO = "Mayoraz - Turnos Barberia";
const DESCRIPCION_POR_DEFECTO =
  "Mayoraz - Reserva tu turno en línea de manera fácil y rápida. Santa clara, Buenos Aires.";
const ICONO_POR_DEFECTO = "/images/logopng.png";

export async function generateMetadata(): Promise<Metadata> {
  const [config, reservas] = await Promise.all([obtenerConfigCacheada(), moduloVisible("RESERVAS_ONLINE")]);

  if (!reservas) return { title: config?.name || "Barbería", robots: { index: false, follow: false } };

  const title = config?.metaTitle || config?.name || TITULO_POR_DEFECTO;
  const description =
    config?.metaDescription || config?.description || DESCRIPCION_POR_DEFECTO;
  const icon = config?.favicon || ICONO_POR_DEFECTO;

  return {
    title,
    description,
    icons: {
      icon,
      shortcut: icon,
      apple: config?.favicon || "/images/app-icon-192.png",
    },
    openGraph: {
      title,
      description,
      images: config?.logo ? [{ url: config.logo }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: config?.logo ? [config.logo] : [],
    },
  };
}
