import { describe, expect, it } from "vitest";
import { destinoCobroAutorizado } from "./destino-cobro";

describe("destino tras iniciar sesión para pagar un turno", () => {
  it("admite la ruta local de un turno", () => {
    expect(destinoCobroAutorizado("/pago/turno/turno-123")).toBe("/pago/turno/turno-123");
  });

  it("conserva el origen del panel al iniciar sesión", () => {
    const destino = "/pago/turno/turno-123?origen=admin";
    expect(destinoCobroAutorizado(destino)).toBe(destino);
  });

  it.each(["?origen=cliente", "?origen=admin&next=/admin", "?origen=admin&origen=admin", "?origen=admin#turnos"])(
    "rechaza el sufijo de origen no permitido: %s",
    (sufijo) => {
      expect(destinoCobroAutorizado(`/pago/turno/turno-123${sufijo}`)).toBeUndefined();
    },
  );

  it.each(["//externo.test/pago/turno/turno-123", "https://externo.test/pago/turno/123", "/pago/turno/%2F%2Fexterno", "/pago/turno/123/../456", "/pago/turno/123?next=/admin", "/plataforma/modulos", null])("rechaza un destino fuera de la ruta permitida: %s", (destino) => {
    expect(destinoCobroAutorizado(destino)).toBeUndefined();
  });
});
