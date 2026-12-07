"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, Scissors, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { MenuMovilHeader } from "@/components/inicio/MenuMovilHeader";
import { NavegacionEscritorioHeader } from "@/components/inicio/NavegacionEscritorioHeader";
import type { HeaderProps } from "@/components/inicio/header-tipos";

export function Header({ config, gorroNavideno = false }: HeaderProps) {
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const [menuSesionAbierto, setMenuSesionAbierto] = useState(false);
  const header = useRef<HTMLElement>(null);
  const botonMovil = useRef<HTMLButtonElement>(null);
  const contenedorSesion = useRef<HTMLDivElement>(null);
  const { data: sesion } = useSession();
  const pathname = usePathname();

  useEffect(() => {
    if (!menuMovilAbierto && !menuSesionAbierto) return;

    const cerrarAlHacerClickFuera = (evento: PointerEvent) => {
      if (!(evento.target instanceof Node)) return;
      if (!header.current?.contains(evento.target)) setMenuMovilAbierto(false);
      if (!contenedorSesion.current?.contains(evento.target)) setMenuSesionAbierto(false);
    };
    const cerrarConEscape = (evento: KeyboardEvent) => {
      if (evento.defaultPrevented || evento.key !== "Escape") return;
      if (menuMovilAbierto && botonMovil.current?.getClientRects().length) {
        botonMovil.current.focus();
      } else if (menuSesionAbierto) {
        contenedorSesion.current?.querySelector("button")?.focus();
      }
      setMenuMovilAbierto(false);
      setMenuSesionAbierto(false);
    };
    document.addEventListener("pointerdown", cerrarAlHacerClickFuera);
    document.addEventListener("keydown", cerrarConEscape);
    return () => {
      document.removeEventListener("pointerdown", cerrarAlHacerClickFuera);
      document.removeEventListener("keydown", cerrarConEscape);
    };
  }, [menuMovilAbierto, menuSesionAbierto]);

  const nombreNegocio = config?.name || "";
  const [primerNombre, ...restoNombre] = nombreNegocio.split(" ");

  return (
    <header ref={header} className="fixed inset-x-0 top-0 z-50 h-16 w-full border-b border-[var(--page-separador)] bg-[var(--admin-surface)] text-[var(--admin-texto-primario)]">
      {pathname === "/" && <a href="#contenido-inicio" className="control-publico sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-4 focus:z-10 focus:rounded-md focus:bg-[var(--admin-surface)] focus:px-4 focus:py-2">Ir al contenido</a>}
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/#home" aria-label={nombreNegocio ? `Inicio de ${nombreNegocio}` : "Inicio"} onClick={() => setMenuMovilAbierto(false)} className="control-publico flex min-h-11 min-w-0 items-center gap-2 rounded-md font-semibold">
          <span className="relative grid size-7 shrink-0 place-items-center overflow-visible">
            {config?.logo
              ? <Image src={config.logo} alt="" width={28} height={28} className="size-7 rounded-full object-contain" />
              : <Scissors className="size-6 text-[var(--page-primary-tinta)]" aria-hidden="true" />}
            {gorroNavideno && (
              <svg
                className="pointer-events-none absolute -top-1.5 -right-0.5 z-10 h-3.5 w-[18px]"
                viewBox="0 0 30 22"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M4 17C8 9 14 4 22 2c-.2 4.4 1.3 8.2 5 11.2L23 18Z" fill="#ba3430" />
                <path d="M4.5 16.8c5.8-3.2 13.5-4.2 22.2-3.5" fill="none" stroke="#f5eee2" strokeLinecap="round" strokeWidth="4" />
                <circle cx="23" cy="3" r="3" fill="#f5eee2" />
              </svg>
            )}
          </span>
          <span className="truncate">{primerNombre} <span className="text-[var(--page-primary-tinta)]">{restoNombre.join(" ")}</span></span>
        </Link>
        <NavegacionEscritorioHeader sesion={sesion} menuSesionAbierto={menuSesionAbierto} setMenuSesionAbierto={setMenuSesionAbierto} contenedorSesion={contenedorSesion} />
        <button ref={botonMovil} type="button" className="control-publico grid size-11 shrink-0 place-items-center rounded-md text-[var(--admin-texto-secundario)] transition-colors hover:bg-[var(--admin-item)] hover:text-[var(--admin-texto-primario)] md:hidden" onClick={() => setMenuMovilAbierto(!menuMovilAbierto)} aria-label={menuMovilAbierto ? "Cerrar menú" : "Abrir menú"} aria-expanded={menuMovilAbierto} aria-controls={menuMovilAbierto ? "navegacion-movil" : undefined}>
          {menuMovilAbierto ? <X className="size-6" aria-hidden="true" /> : <Menu className="size-6" aria-hidden="true" />}
        </button>
      </div>
      {menuMovilAbierto && <MenuMovilHeader sesion={sesion} cerrarMenu={() => setMenuMovilAbierto(false)} />}
    </header>
  );
}
