"use client";

import { usePathname } from "next/navigation";
import { Footer } from "@/components/inicio/Footer";
import dynamic from "next/dynamic";
import { useDecoracionesTemporales } from "@/contextos/ContextoDecoracionesTemporales";
import { esRutaPublicaConDecoraciones } from "@/lib/decoraciones-temporales/es-ruta-publica";

const DecoracionNavidena = dynamic(() => import("@/components/inicio/DecoracionNavidena"));

type AppGateProps = {
  children: React.ReactNode;
  barberiaNombre?: string | null;
  logoUrl?: string | null;
  descripcion?: string | null;
  localidad?: string | null;
  instagram?: string | null;
  whatsapp?: string | null;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
  ciudad?: string | null;
};

export default function AppGate({
  children,
  barberiaNombre,
  logoUrl,
  descripcion,
  localidad,
  instagram,
  whatsapp,
  telefono,
  email,
  direccion,
  ciudad,
}: AppGateProps) {
  const pathname = usePathname();
  const hideFooter = pathname.startsWith("/admin");
  const { decoraciones, pestanaVisible } = useDecoracionesTemporales();
  const decoracionNavidena = esRutaPublicaConDecoraciones(pathname)
    ? decoraciones.find((decoracion) => decoracion.identificador === "navidad")
    : undefined;
  const tieneCapasDecorativas = decoracionNavidena
    && (decoracionNavidena.elementos.luces || decoracionNavidena.elementos.nieve);

  return (
    <>
      {tieneCapasDecorativas && decoracionNavidena && (
        <DecoracionNavidena decoracion={decoracionNavidena} pestanaVisible={pestanaVisible} />
      )}
      {children}

      {!hideFooter && (
        <Footer
          barberiaNombre={barberiaNombre}
          logoUrl={logoUrl}
          descripcion={descripcion}
          localidad={localidad}
          instagram={instagram}
          whatsapp={whatsapp}
          telefono={telefono}
          email={email}
          direccion={direccion}
          ciudad={ciudad}
          saludoNavideno={decoracionNavidena?.elementos.saludoFooter === true}
        />
      )}
    </>
  );
}
