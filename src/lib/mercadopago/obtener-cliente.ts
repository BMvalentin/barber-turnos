import MercadoPagoConfig from "mercadopago";
import { obtenerConfiguracionMP } from "./obtener-config";
import { refrescarTokenMP, requiereRenovacion } from "./refrescar-token";

/** Crea un cliente para la cuenta de cobro conectada por OAuth. */
export async function obtenerClienteMP(): Promise<MercadoPagoConfig> {
  const configuracion = await obtenerConfiguracionMP();
  if (!configuracion?.conectado || !configuracion.accessToken) {
    throw new Error("No hay una cuenta de Mercado Pago conectada");
  }

  const tokenAcceso = requiereRenovacion(configuracion.expiraEn)
    ? await refrescarTokenMP()
    : configuracion.accessToken;
  return new MercadoPagoConfig({
    accessToken: tokenAcceso,
    options: { timeout: 5000 },
  });
}
