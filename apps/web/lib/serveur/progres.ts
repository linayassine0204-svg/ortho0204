import { Prisma, type PrismaClient } from "@app/db";
import {
  alerteInactivite,
  calculerProgres,
  jourLocal,
  semainesDeLaPeriode,
  type AlerteInactivite,
  type ElementEnvoye,
  type PeriodeProgres,
  type RealisationPourProgres,
  type VersionPourProgres,
} from "@app/shared";
import type { Acteur } from "./droits";
import { patientAutorise } from "./patients";

// Progrès à la maison : les données sont réunies ici, les calculs sont les fonctions pures
// de packages/shared/src/progres.ts. On montre des chiffres ; l'orthophoniste interprète.

const JOUR_MS = 24 * 60 * 60 * 1000;

/** Versions ENVOYÉES des programmes du patient (ce que la famille avait à faire). */
async function versionsDuPatient(prisma: PrismaClient, patientId: string) {
  const versions = await prisma.versionProgramme.findMany({
    where: { programme: { patientId } },
    orderBy: { envoyeLe: "asc" },
    select: { envoyeLe: true, contenu: true },
  });
  return versions.map((v): VersionPourProgres => ({
    depuis: jourLocal(v.envoyeLe).date,
    elements: (v.contenu as unknown as ElementEnvoye[]).map((e) => ({
      elementId: e.elementId,
      foisParSemaine: e.foisParSemaine,
      jours: e.jours,
    })),
  }));
}

/** Premier envoi du programme EN COURS (null : aucun programme envoyé). */
async function programmeEnvoyeDepuis(prisma: PrismaClient, patientIds: string[]) {
  const programmes = await prisma.programme.findMany({
    where: { patientId: { in: patientIds }, actif: true },
    select: {
      patientId: true,
      versions: { orderBy: { envoyeLe: "asc" }, take: 1, select: { envoyeLe: true } },
    },
  });
  return new Map(
    programmes
      .filter((p) => p.versions[0])
      .map((p) => [p.patientId, jourLocal(p.versions[0]?.envoyeLe ?? new Date()).date]),
  );
}

/** Dernier exercice FAIT à la maison, par patient (une seule requête). */
async function derniersFaits(prisma: PrismaClient, patientIds: string[]) {
  if (patientIds.length === 0) return new Map<string, string>();
  const lignes = await prisma.$queryRaw<{ patientId: string; derniere: Date }[]>`
    SELECT p."patientId", max(r."date") AS "derniere"
    FROM "realisation" r
    JOIN "element_programme" e ON e."id" = r."elementProgrammeId"
    JOIN "programme" p ON p."id" = e."programmeId"
    WHERE r."fait" AND p."patientId" IN (${Prisma.join(patientIds)})
    GROUP BY p."patientId"`;
  return new Map(lignes.map((l) => [l.patientId, jourLocal(l.derniere).date]));
}

async function seuilDuCabinet(prisma: PrismaClient, cabinetId: string) {
  const c = await prisma.cabinet.findUniqueOrThrow({
    where: { id: cabinetId },
    select: { joursAlerteInactivite: true },
  });
  return c.joursAlerteInactivite;
}

/**
 * Alertes d'inactivité de plusieurs patients (liste des patients, dossier). À appeler
 * après la vérification des droits sur ces patients.
 */
export async function alertesInactivite(
  prisma: PrismaClient,
  cabinetId: string,
  patientIds: string[],
  maintenant = new Date(),
): Promise<Map<string, AlerteInactivite>> {
  const [seuil, depuis, faits] = await Promise.all([
    seuilDuCabinet(prisma, cabinetId),
    programmeEnvoyeDepuis(prisma, patientIds),
    derniersFaits(prisma, patientIds),
  ]);
  const aujourdhui = jourLocal(maintenant).date;
  return new Map(
    patientIds.map((id) => [
      id,
      alerteInactivite({
        derniereFaite: faits.get(id) ?? null,
        programmeDepuis: depuis.get(id) ?? null,
        aujourdhui,
        seuil,
      }),
    ]),
  );
}

/**
 * Sous-partie Progrès : chiffres sur 4, 6 ou 12 semaines, et alerte d'inactivité.
 * Droits : section « progres » (orthophoniste du cabinet ; parent relié, avec consentement).
 * Lecture journalisée.
 */
export async function lireProgres(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  semaines: PeriodeProgres,
  maintenant = new Date(),
) {
  const patient = await patientAutorise(prisma, acteur, patientId, "lire", "progres");
  const aujourdhui = jourLocal(maintenant).date;
  const debut = semainesDeLaPeriode(aujourdhui, semaines)[0]?.debut ?? aujourdhui;
  const [versions, realisations, alertes] = await Promise.all([
    versionsDuPatient(prisma, patientId),
    prisma.realisation.findMany({
      where: {
        element: { programme: { patientId } },
        date: { gte: new Date(new Date(`${debut}T00:00:00Z`).getTime() - JOUR_MS) },
      },
      select: {
        date: true,
        fait: true,
        ressenti: true,
        score: true,
        scoreMax: true,
        niveau: true,
        elementProgrammeId: true,
        element: {
          select: { niveau: true, exercice: { select: { id: true, titre: true } } },
        },
      },
    }),
    alertesInactivite(prisma, patient.cabinetId, [patientId], maintenant),
  ]);
  const progres = calculerProgres({
    versions,
    aujourdhui,
    semaines,
    realisations: realisations.map((r): RealisationPourProgres => ({
      elementId: r.elementProgrammeId,
      exerciceId: r.element.exercice.id,
      titre: r.element.exercice.titre,
      jour: jourLocal(r.date).date,
      fait: r.fait,
      ressenti: r.ressenti,
      score: r.score,
      scoreMax: r.scoreMax,
      niveau: r.niveau ?? r.element.niveau,
    })),
  });
  return {
    progres,
    programmeEnvoye: versions.length > 0,
    alerte: alertes.get(patientId) ?? { alerte: false, jours: null },
  };
}
export type DonneesProgres = Awaited<ReturnType<typeof lireProgres>>;
