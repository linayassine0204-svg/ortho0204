import type { PrismaClient, Role } from "@app/db";
import {
  jourLocal,
  permisParPreferences,
  rappelDu,
  texteEmail,
  textePush,
  type TypeEmail,
  type TypePush,
} from "@app/shared";
import { lireConfig } from "../config";
import { creerEnvoisDus } from "../conseils";
import type { Acteur, SectionRessource } from "../droits";
import { ErreurApi } from "../erreurs";
import { patientAutorise } from "../patients";
import { alertesInactivite } from "../progres";
import type { Canaux } from "./canaux";
import { lirePreferences } from "./preferences";

// Tâche planifiée des notifications (lancée chaque minute : `pnpm notifications`).
// 1. PLANIFIER : rappels dus, nouveaux conseils, nouveaux messages de l'orthophoniste,
//    alertes d'inactivité → lignes de la file `EnvoiNotification` (sans contenu ; la clé
//    unique empêche tout doublon, même si la tâche tourne deux fois).
// 2. ENVOYER : chaque ligne est revérifiée AU MOMENT de l'envoi (préférences, lien avec le
//    patient, consentement, messagerie encore activée) ; sinon elle est ignorée.

const HEURE_MS = 60 * 60 * 1000;
/** Événements récents seulement (conseils, messages) : rien de plus ancien n'est notifié. */
const FENETRE_EVENEMENTS_MS = 48 * HEURE_MS;
/** Un envoi en attente depuis plus longtemps n'a plus de sens : ignoré. */
const PEREMPTION_MS = 48 * HEURE_MS;
const TENTATIVES_MAX = 3;
const FAMILLE: Role[] = ["PARENT", "PATIENT_ADULT"];

type Ligne = {
  userId: string;
  patientId: string | null;
  canal: "PUSH" | "EMAIL";
  type: "RAPPEL" | "CONSEIL" | "MESSAGE" | "ALERTE_INACTIVITE";
  cle: string;
};

/** Comptes famille reliés à un patient (parents, compte du patient). */
async function famillesDe(prisma: PrismaClient, patientIds: string[]) {
  const patients = await prisma.patient.findMany({
    where: { id: { in: patientIds } },
    select: { id: true, compteUserId: true, tuteurs: { select: { parentId: true } } },
  });
  return new Map(
    patients.map((p) => [
      p.id,
      [...p.tuteurs.map((t) => t.parentId), ...(p.compteUserId ? [p.compteUserId] : [])],
    ]),
  );
}

async function planifierRappels(prisma: PrismaClient, maintenant: Date): Promise<Ligne[]> {
  const prefs = await prisma.preferencesNotification.findMany({
    where: { toutCouper: false, rappelHeure: { not: null }, user: { role: { in: FAMILLE } } },
    select: { userId: true },
  });
  const lignes: Ligne[] = [];
  for (const { userId } of prefs) {
    const jour = rappelDu(await lirePreferences(prisma, userId), maintenant);
    if (!jour) continue;
    for (const canal of ["PUSH", "EMAIL"] as const) {
      lignes.push({
        userId,
        patientId: null,
        canal,
        type: "RAPPEL",
        cle: `rappel:${canal}:${userId}:${jour}`,
      });
    }
  }
  return lignes;
}

async function planifierConseils(prisma: PrismaClient, maintenant: Date): Promise<Ligne[]> {
  // Envois hebdomadaires arrivés à échéance : créés ici aussi (même sans ouverture de l'écran).
  const dus = await prisma.planConseil.findMany({
    where: { arreteLe: null, prochainEnvoi: { lte: maintenant } },
    select: { patientId: true },
    distinct: ["patientId"],
  });
  for (const { patientId } of dus) await creerEnvoisDus(prisma, patientId, maintenant);

  const envois = await prisma.envoiConseil.findMany({
    where: {
      envoyeLe: { gte: new Date(maintenant.getTime() - FENETRE_EVENEMENTS_MS), lte: maintenant },
    },
    select: { id: true, patientId: true },
  });
  const familles = await famillesDe(prisma, [...new Set(envois.map((e) => e.patientId))]);
  return envois.flatMap((e) =>
    (familles.get(e.patientId) ?? []).flatMap((userId) =>
      (["PUSH", "EMAIL"] as const).map((canal) => ({
        userId,
        patientId: e.patientId,
        canal,
        type: "CONSEIL" as const,
        cle: `conseil:${canal}:${e.id}:${userId}`,
      })),
    ),
  );
}

async function planifierMessages(prisma: PrismaClient, maintenant: Date): Promise<Ligne[]> {
  const messages = await prisma.message.findMany({
    where: {
      envoyeLe: { gte: new Date(maintenant.getTime() - FENETRE_EVENEMENTS_MS), lte: maintenant },
      auteur: { role: "ORTHO" },
    },
    select: { id: true, fil: { select: { patientId: true } } },
  });
  const familles = await famillesDe(prisma, [...new Set(messages.map((m) => m.fil.patientId))]);
  return messages.flatMap((m) =>
    (familles.get(m.fil.patientId) ?? []).map((userId) => ({
      userId,
      patientId: m.fil.patientId,
      canal: "PUSH" as const,
      type: "MESSAGE" as const,
      cle: `message:${m.id}:${userId}`,
    })),
  );
}

async function planifierAlertes(prisma: PrismaClient, maintenant: Date): Promise<Ligne[]> {
  const aujourdhui = jourLocal(maintenant).date;
  const cabinets = await prisma.cabinet.findMany({
    select: {
      id: true,
      patients: { select: { id: true } },
      utilisateurs: { where: { role: "ORTHO" }, select: { id: true } },
    },
  });
  const lignes: Ligne[] = [];
  for (const c of cabinets) {
    if (c.patients.length === 0 || c.utilisateurs.length === 0) continue;
    const alertes = await alertesInactivite(
      prisma,
      c.id,
      c.patients.map((p) => p.id),
      maintenant,
    );
    for (const [patientId, a] of alertes) {
      if (!a.alerte || a.jours === null) continue;
      // Une alerte par « épisode » d'inactivité (même jour de départ), pas une par jour.
      const depuis = new Date(
        new Date(`${aujourdhui}T12:00:00Z`).getTime() - a.jours * 24 * HEURE_MS,
      )
        .toISOString()
        .slice(0, 10);
      for (const ortho of c.utilisateurs) {
        lignes.push({
          userId: ortho.id,
          patientId,
          canal: "EMAIL",
          type: "ALERTE_INACTIVITE",
          cle: `alerte:${ortho.id}:${patientId}:${depuis}`,
        });
      }
    }
  }
  return lignes;
}

/** Section du dossier qui justifie l'envoi (revérifiée avec `can()` au moment d'envoyer). */
const SECTION: Record<Ligne["type"], SectionRessource> = {
  RAPPEL: "programme",
  CONSEIL: "conseils",
  MESSAGE: "messagerie",
  ALERTE_INACTIVITE: "progres",
};

/** Le compte a-t-il encore accès à ce que l'envoi annonce ? (sans journaliser : rien n'est lu) */
async function encoreAutorise(
  prisma: PrismaClient,
  acteur: Acteur,
  ligne: Ligne,
): Promise<boolean> {
  if (ligne.type === "RAPPEL") {
    // Un rappel n'a de sens qu'avec un programme envoyé, pour un patient relié et consentant.
    const patients = await prisma.patient.findMany({
      where: {
        OR: [{ tuteurs: { some: { parentId: acteur.id } } }, { compteUserId: acteur.id }],
        programmes: { some: { actif: true, versions: { some: {} } } },
      },
      select: { id: true },
    });
    for (const p of patients) {
      if (await verifier(prisma, acteur, p.id, "programme")) return true;
    }
    return false;
  }
  if (!ligne.patientId) return false;
  return verifier(prisma, acteur, ligne.patientId, SECTION[ligne.type]);
}

async function verifier(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  section: SectionRessource,
): Promise<boolean> {
  try {
    // Messagerie désactivée, consentement retiré, lien supprimé… : plus d'envoi.
    await patientAutorise(prisma, acteur, patientId, "lire", section, { journaliser: false });
    return true;
  } catch (erreur) {
    if (erreur instanceof ErreurApi) return false;
    throw erreur;
  }
}

/** Lien neutre de l'e-mail : vers le site, sans identifiant de patient. */
function lienEmail(type: string): string {
  const origine = lireConfig().appOrigin;
  return type === "ALERTE_INACTIVITE" ? `${origine}/patients` : `${origine}/famille`;
}

export interface BilanTache {
  planifies: number;
  envoyes: number;
  ignores: number;
  echecs: number;
}

/** Une passe de la tâche : planifier, puis envoyer ce qui est en attente. */
export async function traiterNotifications(
  prisma: PrismaClient,
  canaux: Canaux,
  maintenant = new Date(),
): Promise<BilanTache> {
  const lignes = [
    ...(await planifierRappels(prisma, maintenant)),
    ...(await planifierConseils(prisma, maintenant)),
    ...(await planifierMessages(prisma, maintenant)),
    ...(await planifierAlertes(prisma, maintenant)),
  ];
  const planifies = lignes.length
    ? (await prisma.envoiNotification.createMany({ data: lignes, skipDuplicates: true })).count
    : 0;

  // Trop vieux pour être encore utile : ignoré.
  await prisma.envoiNotification.updateMany({
    where: { statut: "EN_ATTENTE", creeLe: { lt: new Date(maintenant.getTime() - PEREMPTION_MS) } },
    data: { statut: "IGNORE" },
  });

  const bilan = { planifies, envoyes: 0, ignores: 0, echecs: 0 };
  const enAttente = await prisma.envoiNotification.findMany({
    where: { statut: "EN_ATTENTE" },
    orderBy: { creeLe: "asc" },
    take: 500,
    include: { user: { select: { id: true, role: true, cabinetId: true, email: true } } },
  });

  // Les alertes d'un même orthophoniste partent en UN e-mail.
  const dejaEnvoye = new Set<string>();
  for (const envoi of enAttente) {
    const acteur: Acteur = envoi.user;
    const ligne = envoi as unknown as Ligne;
    const fin = (statut: "ENVOYE" | "IGNORE") =>
      prisma.envoiNotification.update({
        where: { id: envoi.id },
        data: { statut, ...(statut === "ENVOYE" ? { envoyeLe: maintenant } : {}) },
      });
    const preferences = await lirePreferences(prisma, envoi.userId);
    if (
      !permisParPreferences(preferences, envoi.type, envoi.canal) ||
      !(await encoreAutorise(prisma, acteur, ligne))
    ) {
      await fin("IGNORE");
      bilan.ignores += 1;
      continue;
    }
    try {
      let envoye = false;
      if (envoi.canal === "PUSH") {
        const appareils = await prisma.appareilPush.findMany({ where: { userId: envoi.userId } });
        if (appareils.length > 0) {
          const r = await canaux.push.envoyer(
            appareils.map((a) => a.jeton),
            textePush(envoi.type as TypePush),
            envoi.type,
          );
          if (r.jetonsInvalides.length) {
            await prisma.appareilPush.deleteMany({ where: { jeton: { in: r.jetonsInvalides } } });
          }
          envoye = r.envoye;
        }
      } else {
        const groupe = `${envoi.userId}:${envoi.type}`;
        if (envoi.type === "ALERTE_INACTIVITE" && dejaEnvoye.has(groupe)) {
          envoye = true; // déjà annoncée dans l'e-mail de cette passe
        } else {
          envoye = (
            await canaux.email.envoyer(
              envoi.user.email,
              texteEmail(envoi.type as TypeEmail, lienEmail(envoi.type)),
            )
          ).envoye;
          dejaEnvoye.add(groupe);
        }
      }
      await fin(envoye ? "ENVOYE" : "IGNORE");
      if (envoye) bilan.envoyes += 1;
      else bilan.ignores += 1;
    } catch {
      // Aucun détail dans les journaux (ni adresse, ni jeton) ; nouvel essai à la passe suivante.
      const tentatives = envoi.tentatives + 1;
      await prisma.envoiNotification.update({
        where: { id: envoi.id },
        data: { tentatives, statut: tentatives >= TENTATIVES_MAX ? "ECHEC" : "EN_ATTENTE" },
      });
      bilan.echecs += 1;
    }
  }
  return bilan;
}
