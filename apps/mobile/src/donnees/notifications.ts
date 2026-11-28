import type { ModificationPreferences, Preferences } from "@app/shared";
import type { ClientApi } from "../api/client";
import type { Coffre } from "./coffre";
import type { EtatJeton } from "../notifications/telephone";

// Préférences de notification du compte, et ce téléphone (jeton Expo gardé dans le coffre-fort
// pour pouvoir le retirer à la déconnexion).

const CLE_JETON = "notifications.jeton";

export interface ServiceNotifications {
  lire(): Promise<Preferences>;
  enregistrer(d: ModificationPreferences): Promise<Preferences>;
  telephoneActif(): Promise<boolean>;
  /** Demande l'autorisation, puis enregistre ce téléphone auprès de notre serveur. */
  activerTelephone(): Promise<EtatJeton["etat"]>;
  /** Ce téléphone ne reçoit plus rien (déconnexion, ou choix de la personne). */
  desactiverTelephone(): Promise<void>;
}

export function creerServiceNotifications(d: {
  client: ClientApi;
  coffre: Coffre;
  demanderJeton: () => Promise<EtatJeton>;
}): ServiceNotifications {
  const { client, coffre } = d;
  return {
    lire: async () =>
      (await client.get<{ preferences: Preferences }>("/notifications/preferences")).preferences,
    enregistrer: async (modif) =>
      (await client.put<{ preferences: Preferences }>("/notifications/preferences", modif))
        .preferences,
    telephoneActif: async () => (await coffre.lire(CLE_JETON)) !== null,
    async activerTelephone() {
      const r = await d.demanderJeton();
      if (r.etat !== "ok") return r.etat;
      await client.post("/notifications/appareils", { jeton: r.jeton });
      await coffre.ecrire(CLE_JETON, r.jeton);
      return "ok";
    },
    async desactiverTelephone() {
      const jeton = await coffre.lire(CLE_JETON);
      if (!jeton) return;
      await coffre.effacer(CLE_JETON);
      await client.delete("/notifications/appareils", { jeton }).catch(() => undefined);
    },
  };
}
