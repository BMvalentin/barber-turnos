// components/admin/config/PaginaConfigSeccion.tsx
import { moduloVisible } from "@/lib/modulos/consultas";
import { obtenerConfigCacheada } from "@/lib/obtener-config-cacheada";
import GeneralConfigForm from "@/components/admin/config/GeneralConfigForm";
import { MODULOS_CONFIG, type IdModuloConfig } from "@/components/admin/config/modulos-config";
import { requerirAdmin } from "@/lib/seguridad/requerir-admin";
import { redirect } from "next/navigation";

interface PaginaConfigSeccionProps {
  seccion: IdModuloConfig;
}

export default async function PaginaConfigSeccion({ seccion }: PaginaConfigSeccionProps) {
  if (!(await requerirAdmin())) redirect("/admin");

  const reservas = await moduloVisible("RESERVAS_ONLINE");
  if (!reservas && seccion === "apariencia") redirect("/admin/config");
  const config = await obtenerConfigCacheada();
  const modulo = MODULOS_CONFIG.find((modulo) => modulo.id === seccion);

  return (
    <div className="admin-pagina max-w-5xl">
      <header className="admin-encabezado">
        <div>
          <h1>{modulo?.etiqueta ?? "Configuración"}</h1>
          <p>{modulo?.descripcion}</p>
        </div>
      </header>
      <GeneralConfigForm initialData={config} seccionInicial={seccion} reservas={reservas} />
    </div>
  );
}
