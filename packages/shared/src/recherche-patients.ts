import { motsNormalises } from "./bibliotheque.ts";

// Recherche d'un patient pendant la frappe (liste des patients, agenda) :
// chaque mot tapé doit être le début du prénom ou du nom (sans accents, sans casse).

export function patientCorrespond(
  patient: { prenom: string; nom?: string | null },
  recherche: string,
): boolean {
  const tapes = motsNormalises(recherche);
  if (tapes.length === 0) return true;
  const mots = motsNormalises(`${patient.prenom} ${patient.nom ?? ""}`);
  return tapes.every((t) => mots.some((m) => m.startsWith(t)));
}
