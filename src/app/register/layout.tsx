import { redirect } from "next/navigation";
import { moduloVisible } from "@/lib/modulos/consultas";

export default async function RegistroLayout({ children }: { children: React.ReactNode }) {
  if (!(await moduloVisible("RESERVAS_ONLINE"))) redirect("/login");
  return children;
}
