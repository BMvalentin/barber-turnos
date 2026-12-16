"use client";
import { Header } from "@/components/inicio/Header";
import SessionWrapper from "@/components/providers/SessionWrapper";
import type { Session } from "next-auth";
import { usePathname } from "next/navigation";
import { useDecoracionesTemporales } from "@/contextos/ContextoDecoracionesTemporales";
import { esRutaPublicaConDecoraciones } from "@/lib/decoraciones-temporales/es-ruta-publica";

type ConfiguracionHeader = {
  name?: string | null;
  logo?: string | null;
};

export default function LayoutComponent({
  children,
  session,
  config,
}: {
  children: React.ReactNode;
  session: Session | null | undefined;
  config?: ConfiguracionHeader | null;
}) {
  const pathname = usePathname();
  const ocultarHeader = pathname.startsWith("/admin");
  const { decoraciones } = useDecoracionesTemporales();
  const gorroNavideno = esRutaPublicaConDecoraciones(pathname)
    && decoraciones.some((decoracion) => decoracion.identificador === "navidad" && decoracion.elementos.gorroLogo);

  return (
    <SessionWrapper session={session}>
      {!ocultarHeader && <Header config={config} gorroNavideno={gorroNavideno} />}
      {children}
    </SessionWrapper>
  );
}
