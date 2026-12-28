import type { Niveau } from "./bibliotheque.ts";
import { convientPourSeance, type ExercicePropose } from "./seance.ts";

// Suggestions pour le programme à la maison : des RÈGLES SIMPLES, sans IA.
// 1. Ce qui a été travaillé à la dernière séance au cabinet, au même niveau :
//    on continue à la maison ce qu'on a commencé ensemble.
// 2. Puis des exercices nouveaux de la pathologie et de l'âge du patient, au niveau 1,
//    en alternant ses pathologies.
// Jamais un exercice déjà dans le programme.

export const RAISONS_SUGGESTION_PROGRAMME = ["VU_EN_SEANCE", "NOUVEAU"] as const;
export type RaisonSuggestionProgramme = (typeof RAISONS_SUGGESTION_PROGRAMME)[number];

/** Nombre de suggestions montrées à la fois. */
export const SUGGESTIONS_PROGRAMME_AFFICHEES = 3;

export interface SuggestionProgramme {
  exerciceId: string;
  niveau: Niveau;
  raison: RaisonSuggestionProgramme;
}

export interface EntreeSuggestionsProgramme {
  patient: { age: number; pathologies: readonly string[] };
  /** Exercices visibles dans la bibliothèque (dans l'ordre où l'on veut les proposer). */
  exercices: readonly ExercicePropose[];
  /** Exercices de la dernière séance terminée, dans l'ordre de la séance. */
  vusEnSeance: readonly { exerciceId: string; niveau: number }[];
  /** Exercices déjà dans le programme. */
  dansLeProgramme: readonly string[];
  /** Nombre maximum de suggestions (toutes, pas seulement celles affichées). */
  nombre?: number;
}

const versNiveau = (n: number): Niveau => Math.min(3, Math.max(1, Math.round(n))) as Niveau;

/** Suggestions dans l'ordre : d'abord la dernière séance, puis des exercices nouveaux. */
export function suggererProgramme(entree: EntreeSuggestionsProgramme): SuggestionProgramme[] {
  const nombre = entree.nombre ?? 30;
  const pris = new Set(entree.dansLeProgramme);
  const visibles = new Set(entree.exercices.map((e) => e.id));
  const resultat: SuggestionProgramme[] = [];

  for (const vu of entree.vusEnSeance) {
    if (resultat.length >= nombre) return resultat;
    if (pris.has(vu.exerciceId) || !visibles.has(vu.exerciceId)) continue;
    pris.add(vu.exerciceId);
    resultat.push({
      exerciceId: vu.exerciceId,
      niveau: versNiveau(vu.niveau),
      raison: "VU_EN_SEANCE",
    });
  }

  const files = entree.patient.pathologies.map((slug) =>
    entree.exercices.filter(
      (e) => e.categorie.slug === slug && !pris.has(e.id) && convientPourSeance(e, entree.patient),
    ),
  );
  while (resultat.length < nombre && files.some((f) => f.length > 0)) {
    for (const file of files) {
      const suivant = file.shift();
      if (suivant && !pris.has(suivant.id) && resultat.length < nombre) {
        pris.add(suivant.id);
        resultat.push({ exerciceId: suivant.id, niveau: 1, raison: "NOUVEAU" });
      }
    }
  }
  return resultat;
}
