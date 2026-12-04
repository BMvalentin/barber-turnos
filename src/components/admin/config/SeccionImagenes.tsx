// components/admin/config/SeccionImagenes.tsx
import { Image as ImageIcon } from "lucide-react";
import CampoImagen from "@/components/admin/config/CampoImagen";
import type { NombreCampoImagen, ManejarCambio, ManejarArchivo } from "@/components/admin/config/tipos";

interface SeccionImagenesProps {
  reservas: boolean;
  logo: string;
  favicon: string;
  fondo: string;
  campoSubiendo: NombreCampoImagen | null;
  manejarArchivo: ManejarArchivo;
  manejarTexto: ManejarCambio;
  quitarImagen: (campo: NombreCampoImagen) => void;
}

export default function SeccionImagenes({
  reservas,
  logo,
  favicon,
  fondo,
  campoSubiendo,
  manejarArchivo,
  manejarTexto,
  quitarImagen,
}: SeccionImagenesProps) {
  return (
    <div>
      <div className="border-b border-[var(--admin-border)] pb-6">
        <div className="flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-[var(--admin-texto-muted)]" />
          <h2 className="text-lg font-semibold tracking-tight text-[var(--admin-texto-primario)]">
            {reservas ? "Recursos del sitio" : "Logo del comercio"}
          </h2>
        </div>
        <p className="mt-1 text-sm text-[var(--admin-texto-muted)]">
          Podés subir un archivo o usar una URL.
        </p>
      </div>

      <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <CampoImagen
          etiqueta="Logo del negocio"
          campo="logo"
          valor={logo}
          pista="Se muestra en el encabezado y el pie de página."
          claseVistaPrevia="h-10 object-contain"
          proporcionRecorte={1}
          subiendo={campoSubiendo === "logo"}
          manejarArchivo={manejarArchivo}
          manejarTexto={manejarTexto}
          quitarImagen={quitarImagen}
        />

        {reservas && <>
        <CampoImagen
          etiqueta="Favicon"
          campo="favicon"
          valor={favicon}
          pista="Icono de la pestaña del navegador. Cuadrado, ideal 512×512."
          claseVistaPrevia="h-6 w-6 object-contain"
          proporcionRecorte={1}
          subiendo={campoSubiendo === "favicon"}
          manejarArchivo={manejarArchivo}
          manejarTexto={manejarTexto}
          quitarImagen={quitarImagen}
        />

        <CampoImagen
          etiqueta="Imagen de portada"
          campo="backgroundImage"
          valor={fondo}
          pista="Se muestra atenuada detrás de la portada. Recomendado 1920×1080."
          claseVistaPrevia="h-24 w-full object-cover"
          proporcionRecorte={16 / 9}
          subiendo={campoSubiendo === "backgroundImage"}
          manejarArchivo={manejarArchivo}
          manejarTexto={manejarTexto}
          quitarImagen={quitarImagen}
        />
        </>}
      </div>
    </div>
  );
}
