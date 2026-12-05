"use client";

import Link from "next/link";

export default function ErrorMetricas({ reset }: { reset: () => void }) {
  return <section className="admin-pagina">
    <header className="admin-encabezado"><h1>Métricas</h1></header>
    <div className="admin-card space-y-3 p-4" role="alert">
      <p>No se pudo cargar el informe de Métricas.</p>
      <div className="flex flex-wrap gap-2">
        <button className="admin-accion" type="button" onClick={reset}>Volver a intentar</button>
        <Link className="admin-control" href="/admin">Volver a Inicio</Link>
      </div>
    </div>
  </section>;
}
