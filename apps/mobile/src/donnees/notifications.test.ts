import { describe, expect, it, vi } from "vitest";
import type { ClientApi } from "../api/client";
import { coffreMemoire } from "./coffre";
import { creerServiceNotifications } from "./notifications";

// Ce téléphone : inscription seulement si la personne accepte, retrait à la déconnexion.

const client = () =>
  ({
    get: vi.fn(),
    post: vi.fn(async () => undefined),
    put: vi.fn(),
    delete: vi.fn(async () => undefined),
  }) as unknown as ClientApi;

describe("service de notifications (téléphone)", () => {
  it("accepté : le jeton est envoyé à notre serveur et gardé dans le coffre-fort", async () => {
    const c = client();
    const coffre = coffreMemoire();
    const s = creerServiceNotifications({
      client: c,
      coffre,
      demanderJeton: async () => ({ etat: "ok", jeton: "ExponentPushToken[fictif123456]" }),
    });
    expect(await s.activerTelephone()).toBe("ok");
    expect(c.post).toHaveBeenCalledWith("/notifications/appareils", {
      jeton: "ExponentPushToken[fictif123456]",
    });
    expect(await s.telephoneActif()).toBe(true);

    await s.desactiverTelephone();
    expect(c.delete).toHaveBeenCalledWith("/notifications/appareils", {
      jeton: "ExponentPushToken[fictif123456]",
    });
    expect(await s.telephoneActif()).toBe(false);
  });

  it("refusé ou indisponible : rien n'est envoyé", async () => {
    const c = client();
    const s = creerServiceNotifications({
      client: c,
      coffre: coffreMemoire(),
      demanderJeton: async () => ({ etat: "refuse" }),
    });
    expect(await s.activerTelephone()).toBe("refuse");
    expect(c.post).not.toHaveBeenCalled();
    await s.desactiverTelephone();
    expect(c.delete).not.toHaveBeenCalled();
  });
});
