import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refrescarTokenMP } from "./refrescar-token";

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  configuracion_mercadopago: { findUnique: vi.fn(), update: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (ejecutar: (transaccion: typeof tx) => unknown) => ejecutar(tx) },
}));

const config = {
  id: "cuenta-principal", conectado: true, accessToken: "acceso-anterior", refreshToken: "renovacion-anterior",
  mpUserId: "123", expiraEn: new Date(0),
};

describe("renovación OAuth de Mercado Pago", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("MP_CLIENT_ID", "app-prueba");
    vi.stubEnv("MP_CLIENT_SECRET", "secreto-prueba");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("lee la cuenta después del bloqueo y conserva ambos tokens rotados en una escritura", async () => {
    const fetchOAuth = vi.fn().mockResolvedValue(Response.json({
      access_token: "acceso-nuevo", refresh_token: "renovacion-nueva", expires_in: 3600, user_id: 123,
    }));
    vi.stubGlobal("fetch", fetchOAuth);
    tx.configuracion_mercadopago.findUnique
      .mockResolvedValueOnce(config)
      .mockResolvedValueOnce({ ...config, accessToken: "acceso-nuevo", expiraEn: new Date(Date.now() + 3_600_000) });

    await expect(refrescarTokenMP()).resolves.toBe("acceso-nuevo");
    await expect(refrescarTokenMP()).resolves.toBe("acceso-nuevo");

    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.configuracion_mercadopago.findUnique.mock.invocationCallOrder[0],
    );
    expect(fetchOAuth).toHaveBeenCalledTimes(1);
    expect(tx.configuracion_mercadopago.update).toHaveBeenCalledTimes(1);
    expect(tx.configuracion_mercadopago.update).toHaveBeenCalledWith({
      where: { id: config.id },
      data: { accessToken: "acceso-nuevo", refreshToken: "renovacion-nueva", expiraEn: expect.any(Date) },
    });
  });

  it("conserva las credenciales si el proveedor rechaza la renovación", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    tx.configuracion_mercadopago.findUnique.mockResolvedValue(config);

    await expect(refrescarTokenMP()).rejects.toThrow("No se pudo renovar la conexión");
    expect(tx.configuracion_mercadopago.update).not.toHaveBeenCalled();
  });
});
