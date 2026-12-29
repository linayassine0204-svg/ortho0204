import type { Prisma, PrismaClient } from "@app/db";
import {
  ajouterJours,
  chevauchent,
  DUREE_RENDEZ_VOUS_DEFAUT,
  heureLocale,
  heureRendezVousAcceptee,
  instantLocal,
  jourLocal,
  jourRendezVousAccepte,
  joursDeLaSemaine,
  lundiDe,
  type Creneau,
} from "@app/shared";
import { can, type Acteur } from "./droits";
import { erreurs } from "./erreurs";
import { journaliserAcces } from "./journal";
import { listerPatientsVisibles, patientAutorise } from "./patients";

// Agenda de l'orthophoniste. Le prochain rendez-vous d'un patient est sa « prochaine
// séance » : la fin du programme à la maison (recopiée dans la version envoyée).

type Client = PrismaClient | Prisma.TransactionClient;

/** Rendez-vous tel qu'il est affiché (heure de Paris). */
export interface RendezVousVu {
  id: string;
  patientId: string;
  date: string;
  heure: string;
  dureeMinutes: number;
}

const vu = (r: { id: string; patientId: string; debut: Date; dureeMinutes: number }) => ({
  id: r.id,
  patientId: r.patientId,
  date: jourLocal(r.debut).date,
  heure: heureLocale(r.debut),
  dureeMinutes: r.dureeMinutes,
});

/** Prochain rendez-vous du patient (pas encore commencé), ou null. */
export async function prochainRendezVous(
  prisma: Client,
  patientId: string,
  maintenant = new Date(),
): Promise<RendezVousVu | null> {
  const r = await prisma.rendezVous.findFirst({
    where: { patientId, debut: { gt: maintenant } },
    orderBy: { debut: "asc" },
  });
  return r ? vu(r) : null;
}

/**
 * Créneau proposé par défaut pour ce patient : l'heure et la durée de son dernier
 * rendez-vous (sinon 17 h, 30 min).
 */
export async function creneauHabituel(prisma: Client, patientId: string) {
  const r = await prisma.rendezVous.findFirst({
    where: { patientId },
    orderBy: { debut: "desc" },
  });
  return r
    ? { heure: heureLocale(r.debut), dureeMinutes: r.dureeMinutes }
    : { heure: null, dureeMinutes: DUREE_RENDEZ_VOUS_DEFAUT };
}

/** Ce que les écrans du dossier affichent : prochain rendez-vous et créneau habituel. */
export async function infosRendezVous(prisma: Client, patientId: string, maintenant = new Date()) {
  const [prochain, habituel] = await Promise.all([
    prochainRendezVous(prisma, patientId, maintenant),
    creneauHabituel(prisma, patientId),
  ]);
  return {
    prochainRendezVous: prochain,
    creneauHabituel: habituel,
    aujourdhui: jourLocal(maintenant).date,
  };
}

/** Vérifie le créneau (jour, heure) et qu'il est libre pour cet orthophoniste. */
async function verifierCreneau(
  prisma: Client,
  orthoId: string,
  creneau: Creneau,
  maintenant: Date,
  sauf?: string,
): Promise<Date> {
  if (
    !jourRendezVousAccepte(creneau.date, jourLocal(maintenant).date) ||
    !heureRendezVousAcceptee(creneau.heure, creneau.dureeMinutes)
  ) {
    throw erreurs.rendezVousInvalide();
  }
  const debut = instantLocal(creneau.date, creneau.heure);
  const memeJour = await prisma.rendezVous.findMany({
    where: {
      orthoId,
      ...(sauf ? { id: { not: sauf } } : {}),
      debut: {
        gte: new Date(debut.getTime() - 24 * 3_600_000),
        lt: new Date(debut.getTime() + 24 * 3_600_000),
      },
    },
  });
  if (memeJour.some((r) => chevauchent(r, { debut, dureeMinutes: creneau.dureeMinutes }))) {
    throw erreurs.creneauPris();
  }
  return debut;
}

/**
 * Si la prochaine séance change de jour, le programme envoyé (« à faire jusqu'au … »)
 * n'est plus à jour : on le marque à renvoyer.
 */
async function siProchaineChange(
  prisma: Client,
  patientId: string,
  maintenant: Date,
  changer: () => Promise<unknown>,
) {
  const avant = (await prochainRendezVous(prisma, patientId, maintenant))?.date ?? null;
  await changer();
  const apres = (await prochainRendezVous(prisma, patientId, maintenant))?.date ?? null;
  if (avant !== apres) {
    await prisma.programme.updateMany({
      where: { patientId, actif: true },
      data: { modifieLe: maintenant },
    });
  }
}

/**
 * Prend un rendez-vous (sans contrôle des droits : à appeler APRÈS `patientAutorise`).
 * Utilisé par l'agenda et par « Terminer la séance » (dans la même transaction).
 */
export async function prendreRendezVous(
  prisma: Client,
  acteur: Acteur,
  patientId: string,
  creneau: Creneau,
  maintenant = new Date(),
): Promise<RendezVousVu> {
  const debut = await verifierCreneau(prisma, acteur.id, creneau, maintenant);
  let cree: RendezVousVu | null = null;
  await siProchaineChange(prisma, patientId, maintenant, async () => {
    cree = vu(
      await prisma.rendezVous.create({
        data: { patientId, orthoId: acteur.id, debut, dureeMinutes: creneau.dureeMinutes },
      }),
    );
  });
  return cree as unknown as RendezVousVu;
}

const journaliser = (prisma: PrismaClient, acteur: Acteur, patientId: string) =>
  journaliserAcces(prisma, {
    userId: acteur.id,
    patientId,
    section: "fiche",
    action: "MODIFICATION",
  });

/**
 * POST /api/rendez-vous : orthophoniste du cabinet du patient. Renvoie aussi le prochain
 * rendez-vous du patient (pour la ligne « prochaine séance » des écrans du dossier).
 */
export async function creerRendezVous(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  creneau: Creneau,
  maintenant = new Date(),
) {
  await patientAutorise(prisma, acteur, patientId, "modifier", "fiche", { journaliser: false });
  const rendezVous = await prendreRendezVous(prisma, acteur, patientId, creneau, maintenant);
  await journaliser(prisma, acteur, patientId);
  return {
    rendezVous,
    prochainRendezVous: await prochainRendezVous(prisma, patientId, maintenant),
  };
}

/** Rendez-vous de l'agenda de cet orthophoniste (sinon 404, comme s'il n'existait pas). */
async function rendezVousDe(prisma: PrismaClient, acteur: Acteur, id: string) {
  const r = await prisma.rendezVous.findUnique({ where: { id } });
  if (!r || r.orthoId !== acteur.id) throw erreurs.introuvable();
  await patientAutorise(prisma, acteur, r.patientId, "modifier", "fiche", { journaliser: false });
  return r;
}

/** PATCH /api/rendez-vous/:id : déplacer (jour, heure, durée). */
export async function deplacerRendezVous(
  prisma: PrismaClient,
  acteur: Acteur,
  id: string,
  creneau: Creneau,
  maintenant = new Date(),
) {
  const r = await rendezVousDe(prisma, acteur, id);
  const debut = await verifierCreneau(prisma, acteur.id, creneau, maintenant, id);
  let modifie: RendezVousVu | null = null;
  await siProchaineChange(prisma, r.patientId, maintenant, async () => {
    modifie = vu(
      await prisma.rendezVous.update({
        where: { id },
        data: { debut, dureeMinutes: creneau.dureeMinutes },
      }),
    );
  });
  await journaliser(prisma, acteur, r.patientId);
  return {
    rendezVous: modifie as unknown as RendezVousVu,
    prochainRendezVous: await prochainRendezVous(prisma, r.patientId, maintenant),
  };
}

/** DELETE /api/rendez-vous/:id */
export async function supprimerRendezVous(
  prisma: PrismaClient,
  acteur: Acteur,
  id: string,
  maintenant = new Date(),
) {
  const r = await rendezVousDe(prisma, acteur, id);
  await siProchaineChange(prisma, r.patientId, maintenant, () =>
    prisma.rendezVous.delete({ where: { id } }),
  );
  await journaliser(prisma, acteur, r.patientId);
  return { prochainRendezVous: await prochainRendezVous(prisma, r.patientId, maintenant) };
}

/**
 * GET /api/agenda : la semaine (lundi → dimanche) de l'orthophoniste connecté, avec
 * le prénom et le nom des patients, et la liste de ses patients pour en ajouter.
 * Aucune donnée de santé : seulement des créneaux.
 */
export async function lireAgenda(
  prisma: PrismaClient,
  acteur: Acteur,
  jour?: string,
  maintenant = new Date(),
) {
  if (!can(acteur, "lire", { type: "cabinet", id: acteur.cabinetId })) throw erreurs.introuvable();
  const aujourdhui = jourLocal(maintenant).date;
  const lundi = lundiDe(jour ?? aujourdhui);
  const [rendezVous, patients] = await Promise.all([
    prisma.rendezVous.findMany({
      where: {
        orthoId: acteur.id,
        patient: { cabinetId: acteur.cabinetId },
        debut: {
          gte: instantLocal(lundi, "00:00"),
          lt: instantLocal(ajouterJours(lundi, 7), "00:00"),
        },
      },
      include: { patient: { select: { prenom: true, nom: true } } },
      orderBy: { debut: "asc" },
    }),
    listerPatientsVisibles(prisma, acteur),
  ]);
  return {
    lundi,
    jours: joursDeLaSemaine(lundi),
    aujourdhui,
    rendezVous: rendezVous.map((r) => ({
      ...vu(r),
      prenom: r.patient.prenom,
      nom: r.patient.nom,
    })),
    patients: patients.map((p) => ({
      id: p.id,
      prenom: p.prenom,
      nom: "nom" in p ? (p.nom ?? "") : "",
    })),
  };
}
export type Agenda = Awaited<ReturnType<typeof lireAgenda>>;
export type RendezVousAgenda = Agenda["rendezVous"][number];
