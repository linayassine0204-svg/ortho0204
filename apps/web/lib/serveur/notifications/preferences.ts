import type { PrismaClient } from "@app/db";
import {
  PREFERENCES_PAR_DEFAUT,
  type Jour,
  type ModificationPreferences,
  type Preferences,
} from "@app/shared";
import type { Acteur } from "../droits";

// Préférences de notification : chacun ne lit et ne règle que les siennes.

export async function lirePreferences(prisma: PrismaClient, userId: string): Promise<Preferences> {
  const p = await prisma.preferencesNotification.findUnique({ where: { userId } });
  if (!p) return PREFERENCES_PAR_DEFAUT;
  return {
    toutCouper: p.toutCouper,
    rappelJours: p.rappelJours as Jour[],
    rappelHeure: p.rappelHeure,
    pushConseils: p.pushConseils,
    pushMessages: p.pushMessages,
    emails: p.emails,
    alertesInactivite: p.alertesInactivite,
  };
}

export async function modifierPreferences(
  prisma: PrismaClient,
  acteur: Acteur,
  d: ModificationPreferences,
): Promise<Preferences> {
  await prisma.preferencesNotification.upsert({
    where: { userId: acteur.id },
    create: { ...PREFERENCES_PAR_DEFAUT, ...d, userId: acteur.id },
    update: d,
  });
  return lirePreferences(prisma, acteur.id);
}

/** Téléphone de ce compte (un jeton passe au dernier compte connecté sur le téléphone). */
export async function enregistrerAppareil(prisma: PrismaClient, acteur: Acteur, jeton: string) {
  await prisma.appareilPush.upsert({
    where: { jeton },
    create: { jeton, userId: acteur.id },
    update: { userId: acteur.id },
  });
}

/** Retire ce téléphone (déconnexion, notifications coupées) : seulement pour son compte. */
export async function retirerAppareil(prisma: PrismaClient, acteur: Acteur, jeton: string) {
  await prisma.appareilPush.deleteMany({ where: { jeton, userId: acteur.id } });
}
