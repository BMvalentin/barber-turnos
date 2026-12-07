export interface FooterProps {
  barberiaNombre?: string | null;
  logoUrl?: string | null;
  descripcion?: string | null;
  localidad?: string | null;
  instagram?: string | null;
  whatsapp?: string | null;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
  ciudad?: string | null;
  saludoNavideno?: boolean;
}

export type MarcaFooterProps = Pick<FooterProps, "barberiaNombre" | "logoUrl" | "descripcion">;
export type ContactoFooterProps = Pick<FooterProps, "telefono" | "email" | "direccion" | "ciudad" | "whatsapp" | "instagram">;
