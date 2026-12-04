import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { signOut } from "@/auth";
import { obtenerSesionAutenticada } from "@/lib/seguridad/requerir-sesion";
import { requerirDesarrollador } from "@/lib/seguridad/requerir-desarrollador";
import PanelModulos from "@/components/modulos/PanelModulos";

export const metadata = { title: "Módulos", robots: { index: false, follow: false } };

export default async function ModulosPage({ searchParams }: {
  searchParams?: Promise<{ antes?: string | string[] }>;
} = {}) {
  const sesion = await obtenerSesionAutenticada();
  if (!sesion) redirect("/login");
  if (!(await requerirDesarrollador())) notFound();
  const { antes } = (await searchParams) ?? {};
  const revisionAnterior = typeof antes === "string" && /^\d{1,10}$/.test(antes) ? Number(antes) : undefined;

  async function cerrarSesion() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <div className="admin-shell min-h-dvh bg-[var(--admin-background)] text-[var(--admin-texto-primario)]">
      <header className="border-b border-[var(--admin-border)] bg-[var(--admin-surface)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <nav aria-label="Plataforma">
            <Link href="/plataforma/modulos" aria-current="page" className="font-semibold">Módulos</Link>
          </nav>
          <form action={cerrarSesion}>
            <button type="submit" className="admin-accion">Cerrar sesión</button>
          </form>
        </div>
      </header>
      <main className="admin-pagina mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-7">
        <header className="admin-encabezado">
          <div>
            <h1>Módulos</h1>
            <p>Consultá qué módulos están habilitados y revisá el historial de cambios.</p>
          </div>
        </header>
        <Suspense fallback={<p role="status" className="admin-card p-4 text-sm">Cargando configuración de módulos…</p>}>
          <PanelModulos antes={revisionAnterior} />
        </Suspense>
      </main>
    </div>
  );
}
