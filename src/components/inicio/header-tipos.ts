import type { Session } from "next-auth";
import type { Dispatch, RefObject, SetStateAction } from "react";

export interface HeaderProps {
  reservas: boolean;
  agenda: boolean;
  config?: { name?: string | null; logo?: string | null } | null;
}

export interface NavegacionEscritorioHeaderProps {
  reservas: boolean;
  agenda: boolean;
  sesion: Session | null;
  menuSesionAbierto: boolean;
  setMenuSesionAbierto: Dispatch<SetStateAction<boolean>>;
  contenedorSesion: RefObject<HTMLDivElement | null>;
}

export interface MenuMovilHeaderProps {
  reservas: boolean;
  agenda: boolean;
  sesion: Session | null;
  cerrarMenu: () => void;
}
