import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Users,
  UsersRound,
  CircleUserRound,
  Scissors,
  Landmark,
  Calendar,
  Settings,
  Building2,
  MapPin,
  Palette,
  Image as ImageIcon,
  Clock,
} from "lucide-react";
import type { RolPanel } from "@/types/usuario";

export interface ItemNavegacion {
  titulo: string;
  href: string;
  requiere?: "agenda" | "reservas" | "cobros" | "avisos" | "movimientos" | "liquidaciones" | "finanzas";
  icono: LucideIcon;
  externo?: boolean;
  roles?: readonly RolPanel[];
  tituloPorRol?: Partial<Record<RolPanel, string>>;
}

export interface GrupoDesplegable {
  titulo: string;
  icono: LucideIcon;
  items: ItemNavegacion[];
}

export type EntradaNavegacion = ItemNavegacion | GrupoDesplegable;

export interface GrupoNavegacion {
  titulo: string;
  tituloPorRol?: Partial<Record<RolPanel, string>>;
  items: EntradaNavegacion[];
}

export const GRUPOS_NAVEGACION: GrupoNavegacion[] = [
  {
    titulo: "Principal",
    tituloPorRol: { EMPLEADO: "Inicio" },
    items: [
      {
        titulo: "Inicio",
        tituloPorRol: { EMPLEADO: "Mi resumen" },
        href: "/admin",
        icono: LayoutDashboard,
      },
    ],
  },
  {
    titulo: "Operación",
    tituloPorRol: { EMPLEADO: "Agenda" },
    items: [
      {
        titulo: "Turnos",
        tituloPorRol: { EMPLEADO: "Mis turnos" },
        href: "/admin/turno", requiere: "agenda",
        icono: Calendar,
      },
      { titulo: "Empleados", href: "/admin/barbero", icono: UsersRound, roles: ["ADMIN"] },
      { titulo: "Usuarios", href: "/admin/usuarios", icono: Users, roles: ["ADMIN"] },
    ],
  },
  {
    titulo: "Trabajo",
    tituloPorRol: { EMPLEADO: "Mi espacio" },
    items: [
      { titulo: "Servicios", href: "/admin/servicio", requiere: "agenda", icono: Scissors, roles: ["ADMIN", "EMPLEADO"] },
      {
        titulo: "Mi perfil",
        tituloPorRol: { EMPLEADO: "Mis datos" },
        href: "/admin/barbero/perfil",
        icono: CircleUserRound,
        roles: ["ADMIN", "EMPLEADO"],
      },
      {
        titulo: "Horarios",
        tituloPorRol: { EMPLEADO: "Mis horarios" },
        href: "/admin/config/empleados/horarios-laborales", requiere: "agenda",
        icono: Clock,
        roles: ["ADMIN", "EMPLEADO"],
      },
    ],
  },
  {
    titulo: "Finanzas",
    items: [
      { titulo: "Movimientos", href: "/admin/movimientos", icono: Landmark, requiere: "movimientos", roles: ["ADMIN"] },
      { titulo: "Liquidaciones", href: "/admin/liquidaciones", icono: Landmark, requiere: "liquidaciones", roles: ["ADMIN"] },
      { titulo: "Mis liquidaciones y pagos", href: "/admin/mis-liquidaciones", icono: Landmark, requiere: "liquidaciones", roles: ["EMPLEADO"] },
      { titulo: "Integraciones financieras", href: "/admin/config/integraciones-financieras", icono: Settings, requiere: "finanzas", roles: ["ADMIN"] },
    ],
  },
  {
    titulo: "Negocio",
    items: [
      {
        titulo: "Configuración",
        icono: Settings,
        items: [
          { titulo: "Información general", href: "/admin/config", icono: Building2, roles: ["ADMIN"] },
          {
            titulo: "Ubicación y contacto",
            href: "/admin/config/ubicacion-contacto",
            icono: MapPin,
            roles: ["ADMIN"],
          },
          { titulo: "Configuración de pagos", href: "/admin/config/medios-pago", requiere: "cobros", icono: Landmark, roles: ["ADMIN"] },
          { titulo: "Avisos de turnos", href: "/admin/config/notificaciones", icono: Settings, requiere: "avisos", roles: ["ADMIN"] },
          { titulo: "Apariencia", href: "/admin/config/apariencia", requiere: "reservas", icono: Palette, roles: ["ADMIN"] },
          { titulo: "Imágenes", href: "/admin/config/imagenes", icono: ImageIcon, roles: ["ADMIN"] },
          {
            titulo: "Feriados y excepciones",
            href: "/admin/config/empleados/horarios-laborales/excepciones", requiere: "agenda",
            icono: Calendar,
            roles: ["ADMIN"],
          },
        ],
      },
    ],
  },
];
