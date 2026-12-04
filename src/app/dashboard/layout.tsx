// app/dashboard/layout.tsx
import { requerirSesion } from "@/lib/seguridad/requerir-sesion";
import { requerirDesarrollador } from "@/lib/seguridad/requerir-desarrollador";
import { redirect } from "next/navigation";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requerirSesion();

  if (!session?.user) {
    redirect(await requerirDesarrollador() ? "/plataforma/modulos" : "/login");
  }

  return <>{children}</>;
}
