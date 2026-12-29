import type { PrismaClient } from "@app/db";
import { historiqueExercices, jourLocal, type HistoriqueExercice } from "@app/shared";

/**
 * Historique de chaque exercice pour un patient (séances terminées au cabinet, réalisations
 * à la maison). Pas de contrôle de droits ici : à appeler seulement depuis une lecture qui a
 * déjà vérifié l'accès au dossier et journalisé la lecture (Préparation, Programme).
 */
export async function historiquePatient(
  prisma: PrismaClient,
  patientId: string,
): Promise<Record<string, HistoriqueExercice>> {
  const [seances, realisations] = await Promise.all([
    prisma.seance.findMany({
      where: { patientId, termineeLe: { not: null } },
      select: {
        date: true,
        elements: { where: { retenu: true }, select: { exerciceId: true, niveau: true } },
      },
    }),
    prisma.realisation.findMany({
      where: { fait: true, element: { programme: { patientId } } },
      select: {
        date: true,
        fait: true,
        ressenti: true,
        score: true,
        scoreMax: true,
        element: { select: { exerciceId: true } },
      },
    }),
  ]);
  return historiqueExercices(
    seances.map((s) => ({ jour: jourLocal(s.date).date, exercices: s.elements })),
    realisations.map((r) => ({
      exerciceId: r.element.exerciceId,
      jour: jourLocal(r.date).date,
      fait: r.fait,
      ressenti: r.ressenti,
      score: r.score,
      scoreMax: r.scoreMax,
    })),
  );
}
