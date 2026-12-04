import Link from "next/link";
import { ZONA_HORARIA } from "@/lib/constants";
import { CATALOGO_MODULOS } from "@/lib/modulos/catalogo";
import { obtenerHistorialModular, obtenerModulos } from "@/lib/modulos/consultas";
import CatalogoModulos from "./CatalogoModulos";

const formatoFecha = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: ZONA_HORARIA,
});

export default async function PanelModulos({ antes }: { antes?: number }) {
  try {
    const [configuracion, historial] = await Promise.all([obtenerModulos(), obtenerHistorialModular(antes)]);
    const inicializada = configuracion.estado === "inicializada";
    return (
      <div className="space-y-7">
        <p role={inicializada ? undefined : "status"} className="text-sm text-[var(--admin-texto-secundario)]">
          {inicializada
            ? <>Revisión {configuracion.revision} · <time dateTime={configuracion.modificadaEn.toISOString()}>{formatoFecha.format(configuracion.modificadaEn)}</time></>
            : "La configuración de módulos todavía no está inicializada."}
        </p>
        <CatalogoModulos configuracion={inicializada ? configuracion : null} />
        <section aria-labelledby="historial-modulos" className="space-y-3">
          <h2 id="historial-modulos" className="text-lg font-semibold">Historial de modificaciones</h2>
          {historial.eventos.length === 0 ? (
            <p className="admin-card p-4 text-sm text-[var(--admin-texto-secundario)]">{antes ? "No hay modificaciones anteriores." : "Todavía no se registraron modificaciones."}</p>
          ) : (
            <ol className="admin-card divide-y divide-[var(--admin-border)]">
              {historial.eventos.map(({ revision, fecha, actorId, motivo, cambios }) => (
                <li key={revision} className="space-y-2 p-4 sm:p-5">
                  <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <h3 className="font-semibold">Revisión {revision}</h3>
                    <time dateTime={fecha.toISOString()} className="text-[var(--admin-texto-secundario)]">{formatoFecha.format(fecha)}</time>
                  </div>
                  <p className="text-sm [overflow-wrap:anywhere]">{motivo}</p>
                  <ul className="list-inside list-disc text-sm text-[var(--admin-texto-secundario)]">
                    {cambios.map(({ id, anterior, nuevo }) => (
                      <li key={id}>{CATALOGO_MODULOS[id].nombre} de {anterior ? "habilitado" : "deshabilitado"} a {nuevo ? "habilitado" : "deshabilitado"}</li>
                    ))}
                  </ul>
                  <p className="text-sm text-[var(--admin-texto-secundario)] [overflow-wrap:anywhere]">Operador {actorId}</p>
                </li>
              ))}
            </ol>
          )}
          {(antes !== undefined || historial.siguiente !== undefined) && (
            <nav aria-label="Páginas del historial" className="flex flex-wrap gap-2">
              {antes !== undefined && <Link href="/plataforma/modulos#historial-modulos" className="admin-control">Ver cambios recientes</Link>}
              {historial.siguiente !== undefined && <Link href={`/plataforma/modulos?antes=${historial.siguiente}#historial-modulos`} className="admin-control">Ver cambios anteriores</Link>}
            </nav>
          )}
        </section>
      </div>
    );
  } catch (error) {
    console.error("No se pudo leer la configuración modular:", error instanceof Error ? error.name : "desconocido");
    return (
      <div role="alert" className="admin-card space-y-2 p-4 text-sm">
        <p>No se pudo consultar la configuración de módulos. Volvé a cargar la página para intentarlo de nuevo.</p>
        <form action="/plataforma/modulos"><button type="submit" className="admin-control">Volver a cargar</button></form>
      </div>
    );
  }
}
