import { CATALOGO_MODULOS, IDS_MODULOS, NUCLEO, permiteCambiarModulo, type IdModulo } from "@/lib/modulos/catalogo";
import type { EstadosModulos } from "@/lib/modulos/configuracion";
import FormularioModulos from "./FormularioModulos";

const estadosImplementacion = {
  INTEGRACION_PENDIENTE: "Controles pendientes",
  PENDIENTE_IMPLEMENTACION: "Pendiente de implementación",
  OPERATIVO: "Operativo",
};

function nombresModulos(ids: readonly IdModulo[]) {
  return ids.map((id) => CATALOGO_MODULOS[id].nombre).join(", ");
}

export default function CatalogoModulos({ configuracion }: {
  configuracion: { estados: EstadosModulos; revision: number } | null;
}) {
  const estados = configuracion?.estados;
  const habilitados = estados ? IDS_MODULOS.filter((id) => estados[id]) : null;
  const bloqueantes = (id: IdModulo) => habilitados?.filter((otro) =>
    CATALOGO_MODULOS[otro].requiere.includes(id) && !permiteCambiarModulo(otro)) ?? [];
  const esEditable = (id: IdModulo) => configuracion !== null && permiteCambiarModulo(id) && bloqueantes(id).length === 0;
  const editable = IDS_MODULOS.some(esEditable);
  const listado = (
    <ul className="admin-card divide-y divide-[var(--admin-border)]">
      <li className="grid gap-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:p-5">
        <div className="space-y-1">
          <h3 className="font-semibold">{NUCLEO.nombre}</h3>
          <p className="text-sm text-[var(--admin-texto-secundario)]">{NUCLEO.descripcion}</p>
        </div>
        <span className="admin-distintivo w-fit bg-[var(--admin-exito-suave)] text-[var(--admin-exito)]">Siempre activo</span>
      </li>
      {IDS_MODULOS.map((id) => {
        const modulo = CATALOGO_MODULOS[id];
        const estado = estados?.[id];
        const puedeCambiar = esEditable(id);
        const bloqueados = bloqueantes(id);
        const dependientes = habilitados?.filter((otro) => CATALOGO_MODULOS[otro].requiere.includes(id)) ?? [];

        return (
          <li key={id} className="grid gap-x-5 gap-y-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-5">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h3 className="font-semibold">{modulo.nombre}</h3>
                <span className="admin-distintivo bg-[var(--admin-item)] text-[var(--admin-texto-secundario)]">{estadosImplementacion[modulo.implementacion]}</span>
              </div>
              <p className="text-sm text-[var(--admin-texto-secundario)]">{modulo.descripcion}</p>
            </div>
            <div className="flex items-center gap-2 text-sm sm:justify-end sm:self-start">
              {puedeCambiar && <input type="hidden" name="modulos" value={id} />}
              <label className="inline-flex h-11 items-center gap-2 sm:h-auto">
                <span className="sr-only">{modulo.nombre}</span>
                <input key={configuracion?.revision} type="checkbox" role="switch" name={id} value="habilitado"
                  disabled={!puedeCambiar} defaultChecked={estado === true}
                  className="relative h-6 w-11 shrink-0 appearance-none rounded-full border border-[var(--admin-border-fuerte)] bg-[var(--admin-item)] after:absolute after:top-0.5 after:left-0.5 after:size-[18px] after:rounded-full after:bg-[var(--admin-texto-secundario)] checked:bg-[var(--page-primary)] checked:after:translate-x-5 checked:after:bg-[var(--page-primary-foreground)] disabled:cursor-not-allowed disabled:opacity-65" />
                {!puedeCambiar && <span>{estado === undefined ? "Sin inicializar" : estado ? "Habilitado" : "Deshabilitado"}</span>}
              </label>
            </div>
            <div className="space-y-1.5 text-sm text-[var(--admin-texto-secundario)] sm:col-span-2">
              <ul aria-label={`Funciones de ${modulo.nombre}`} className="flex flex-wrap gap-x-5 gap-y-1">
                {modulo.funcionalidades.map((funcion) => <li key={funcion} className="list-inside list-disc">{funcion}</li>)}
              </ul>
              <p>{modulo.requiere.length ? <>Requiere <strong>{nombresModulos(modulo.requiere)}</strong>.</> : "Puede funcionar de forma independiente."}</p>
              {modulo.integracionesOpcionales.length > 0 && <p>Integraciones opcionales con {nombresModulos(modulo.integracionesOpcionales)}.</p>}
              {modulo.alDesactivar && <p>{modulo.alDesactivar}</p>}
              {bloqueados.length > 0 ? (
                <p className="text-[var(--admin-aviso)]">El interruptor está bloqueado mientras {nombresModulos(bloqueados)} sigan activos y sus controles estén pendientes.</p>
              ) : dependientes.length > 0 && <p className="text-[var(--admin-aviso)]">Para desactivarlo, incluí también en el cambio a {nombresModulos(dependientes)}.</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <section aria-labelledby="catalogo-modulos" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="catalogo-modulos" className="text-lg font-semibold">Módulos disponibles</h2>
        <p className="text-sm tabular-nums text-[var(--admin-texto-secundario)]">
          {IDS_MODULOS.length} en catálogo{habilitados && <> · {habilitados.length} habilitados · {IDS_MODULOS.length - habilitados.length} deshabilitados</>}
        </p>
      </div>
      {!editable && <p className="text-sm text-[var(--admin-texto-secundario)]">Los interruptores se habilitarán cuando cada módulo tenga sus controles de acceso completos.</p>}
      {editable && configuracion ? <FormularioModulos revision={configuracion.revision}>{listado}</FormularioModulos> : listado}
    </section>
  );
}
