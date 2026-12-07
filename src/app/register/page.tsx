import FormularioRegistro from "@/components/auth/FormularioRegistro";
import { redirigirSesionIniciada } from "@/lib/seguridad/resolver-destino-post-login";

export default async function PaginaRegistro() {
  await redirigirSesionIniciada();
  return <FormularioRegistro />;
}
