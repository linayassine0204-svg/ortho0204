import type { Prisma, PrismaClient } from "@app/db";
import { jourLocal, prochaineSeanceAcceptee } from "@app/shared";
import type { Acteur } from "./droits";
import { erreurs } from "./erreurs";
import { journaliserAcces } from "./journal";
import { patientAutorise } from "./patients";

// Date de la prochaine séance d'un patient : fixée par l'orthophoniste du cabinet
// (fin de séance ou écran Programme). C'est la fin du programme à la maison.

type Client = PrismaClient | Prisma.TransactionClient;

/** Date (AAAA-MM-JJ) stockée en colonne DATE → texte, ou null. */
export const versDateIso = (d: Date | null | undefined): string | null =>
  d ? d.toISOString().slice(0, 10) : null;

const versColonne = (date: string | null) => (date ? new Date(`${date}T00:00:00Z`) : null);

/** Vérifie la date (demain → un an) ; null efface. À appeler APRÈS le contrôle des droits. */
export async function enregistrerProchaineSeance(
  prisma: Client,
  patientId: string,
  date: string | null,
  maintenant = new Date(),
) {
  if (date !== null && !prochaineSeanceAcceptee(date, jourLocal(maintenant).date)) {
    throw erreurs.prochaineSeanceInvalide();
  }
  const avant = await prisma.patient.findUniqueOrThrow({
    where: { id: patientId },
    select: { prochaineSeance: true },
  });
  if (versDateIso(avant.prochaineSeance) === date) return;
  await prisma.patient.update({
    where: { id: patientId },
    data: { prochaineSeance: versColonne(date) },
  });
  // La famille voit la date de la version envoyée : le programme est à renvoyer.
  await prisma.programme.updateMany({
    where: { patientId, actif: true },
    data: { modifieLe: maintenant },
  });
}

/** PUT /api/patients/:id/prochaine-seance : orthophoniste du cabinet seulement. */
export async function modifierProchaineSeance(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  date: string | null,
  maintenant = new Date(),
) {
  await patientAutorise(prisma, acteur, patientId, "modifier", "programme");
  await enregistrerProchaineSeance(prisma, patientId, date, maintenant);
  await journaliserAcces(prisma, {
    userId: acteur.id,
    patientId,
    section: "programme",
    action: "MODIFICATION",
  });
  return { date };
}
