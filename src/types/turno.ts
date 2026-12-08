/* Tipos compartidos del flujo de creación de turnos. */

import type { Prisma } from "../../generated/prisma/client";
import {
  ESTADOS_TURNO,
  SELECCION_BARBERO_PUBLICA,
  SELECCION_USUARIO_BASICA,
} from "@/lib/constants";
import type { ActionState } from "@/types/action-state";
import type { MedioCobroManual } from "@/types/pago";

export type MedioCobroTurno = MedioCobroManual | "MERCADO_PAGO";

export type HorarioNoDisponible = { barberoId: string; horario: string };
export type EstadoFormularioTurno = ActionState<TurnoConDetalle> & {
  horarioNoDisponible?: HorarioNoDisponible;
};

export type ServicioData = {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio: number;
  duracion: number;
  descuento: number | null;
  senia: number | null;
};

export type BarberoData = {
  id: string;
  nombre: string;
  srcImage?: string | null;
  estado?: boolean;
};

export type UsuarioData = {
  id: string;
  name: string | null;
  email: string | null;
  esInvitado: boolean;
  emailContacto: string | null;
};

export type RelacionData = {
  barberoId: string;
  servicioId: string;
};

export type DatosCatalogoTurno = {
  servicios: ServicioData[];
  barberos: BarberoData[];
  relaciones: RelacionData[];
  usuarios: UsuarioData[];
};

export type TurnoCreado = {
  id: string;
  precioCongelado: number;
  seniaCongelada: number;
  servicioNombre?: string;
  barberoNombre?: string;
  horarioReservado?: Date | string;
  estadoPago?: string;
  estado?: string;
  tipoPago?: string | null;
};

/* Turno con cliente, barbero y servicio incluidos (createTurno, actualizarTurno). */
export type TurnoConDetalle = Omit<
  Prisma.turnoGetPayload<{
    include: {
      user: { select: typeof SELECCION_USUARIO_BASICA };
      barbero: { select: typeof SELECCION_BARBERO_PUBLICA };
      servicio: true;
    };
  }>,
  "precioCongelado" | "seniaCongelada" | "elegibleComision" | "porcentajeAlCompletar" | "servicio"
> & {
  precioCongelado: number;
  seniaCongelada: number;
  mediosCobro?: MedioCobroTurno[];
  /* El servicio se serializa con montos numéricos: los Decimal de Prisma
     no pueden viajar de Server a Client Components. */
  servicio: Omit<
    Prisma.servicioGetPayload<Prisma.servicioDefaultArgs>,
    "precio" | "senia" | "descuento"
  > & {
    precio: number;
    senia: number;
    descuento: number;
  };
};

/* Turno con relaciones mínimas para la confirmación de pago (confirmarPagoTurno). */
export type TurnoPagoConfirmado = Omit<
  Prisma.turnoGetPayload<{
    include: {
      user: { select: { name: true } };
      servicio: { select: { nombre: true } };
      barbero: { select: { nombre: true } };
    };
  }>,
  "precioCongelado" | "seniaCongelada" | "elegibleComision" | "porcentajeAlCompletar"
> & { precioCongelado: number; seniaCongelada: number };

/* Turno sin relaciones (completedTurno). */
export type TurnoResumen = Omit<
  Prisma.turnoGetPayload<Prisma.turnoDefaultArgs>,
  "precioCongelado" | "seniaCongelada" | "elegibleComision" | "porcentajeAlCompletar"
> & { precioCongelado: number; seniaCongelada: number };

/* Turno listado (getTurnos del admin/dashboard), sin claves ni referencias de pago. */
export type TurnoListado = Omit<
  Prisma.turnoGetPayload<{
    select: {
      id: true;
      userId: true;
      clienteNombre: true;
      clienteApellido: true;
      clienteTelefono: true;
      clienteEmail: true;
      barberoId: true;
      servicioId: true;
      horarioReservado: true;
      precioCongelado: true;
      seniaCongelada: true;
      estado: true;
      estadoPago: true;
      tipoPago: true;
      metodoPago: true;
      user: { select: typeof SELECCION_USUARIO_BASICA };
      servicio: { select: { id: true; nombre: true; duracion: true } };
      barbero: { select: { id: true; nombre: true } };
    };
  }>,
  "precioCongelado" | "seniaCongelada" | "estado"
> & {
  precioCongelado: number;
  seniaCongelada: number;
  estado: (typeof ESTADOS_TURNO)[number];
  mediosCobro?: MedioCobroTurno[];
};

/* DTO aplanado del panel de testing de Mercado Pago (test-mp). */
export type TurnoPruebaMp = {
  id: string;
  estado: string;
  horarioReservado: string;
  precioCongelado: number;
  seniaCongelada: number;
  mpPreferenceId: string | null;
  mpPaymentId: string | null;
  userName: string | null;
  userEmail: string | null;
  servicioNombre: string;
  barberoNombre: string;
};
