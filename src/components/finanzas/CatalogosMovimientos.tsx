import { guardarCatalogoFinanciero } from "@/actions/movimientos/movimientos.actions";
import type { categoria_movimiento, medio_financiero } from "../../../generated/prisma/client";
import FormularioFinanciero from "./FormularioFinanciero";

export const CAMPO_FINANCIERO = "min-w-0 w-full rounded-lg border border-[var(--admin-border-fuerte)] bg-[var(--admin-item)] p-2 text-sm";

export default function CatalogosMovimientos({ categorias, medios }: { categorias?: categoria_movimiento[]; medios: medio_financiero[] }) {
  const catalogos = [
    ...(categorias ? [{ catalogo: "categoria", titulo: "Categorías", items: categorias.map((c) => ({ id: c.id, texto: `${c.nombre} · ${c.tipo.toLowerCase()}`, activo: c.activa })) }] : []),
    { catalogo: "medio", titulo: "Medios de pago", items: medios.map((m) => ({ id: m.id, texto: `${m.nombre} · ${m.esEfectivo ? "Efectivo" : "Otros medios"}`, activo: m.activo })) },
  ];
  return <section className="grid gap-3 lg:grid-cols-2" aria-label="Catálogos financieros">
    {catalogos.map(({ catalogo, titulo, items }) => <details className="admin-card p-4" key={catalogo}>
      <summary className="cursor-pointer font-semibold">{titulo}</summary>
      <div className="mt-3 space-y-4">
        <FormularioFinanciero accion={guardarCatalogoFinanciero} texto="Agregar">
          <input type="hidden" name="catalogo" value={catalogo} />
          <label className="block">Nombre<input className={CAMPO_FINANCIERO} type="text" name="nombre" required maxLength={100} /></label>
          {catalogo === "categoria"
            ? <label className="block">Tipo<select className={CAMPO_FINANCIERO} name="tipo"><option value="INGRESO">Ingreso</option><option value="EGRESO">Egreso</option></select></label>
            : <label className="block">Grupo de caja<select className={CAMPO_FINANCIERO} name="canal" defaultValue="otros"><option value="otros">Transferencias y otros medios</option><option value="efectivo">Efectivo</option></select></label>}
        </FormularioFinanciero>
        <ul className="divide-y divide-[var(--admin-border)]">{items.map(({ id, texto, activo }) => <li className="grid gap-2 py-3 sm:grid-cols-[1fr_auto]" key={id}>
          <span>{texto} · {activo ? "Activo" : "Inactivo"}</span>
          <FormularioFinanciero accion={guardarCatalogoFinanciero} texto={activo ? "Desactivar" : "Reactivar"}>
            <input type="hidden" name="catalogo" value={catalogo} /><input type="hidden" name="id" value={id} />
            <input type="hidden" name="estado" value={activo ? "desactivar" : "activar"} />
          </FormularioFinanciero>
        </li>)}</ul>
      </div>
    </details>)}
  </section>;
}
