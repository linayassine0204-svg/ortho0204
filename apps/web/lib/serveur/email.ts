import { texteEmail } from "@app/shared";
import { canaux } from "./notifications/canaux";

// E-mails envoyés tout de suite (invitation). Texte neutre : seulement un lien, jamais le
// prénom du patient ni une donnée de santé. En développement, capturé dans la boîte locale.

export interface ExpediteurInvitation {
  envoyerInvitation(destinataire: string, lien: string): Promise<{ envoye: boolean }>;
}

export function expediteur(): ExpediteurInvitation {
  return {
    envoyerInvitation: (destinataire, lien) =>
      canaux().email.envoyer(destinataire, texteEmail("INVITATION", lien)),
  };
}
