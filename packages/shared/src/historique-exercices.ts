// Historique de chaque exercice pour un patient : combien de fois il a été fait en séance
// (au cabinet) et à la maison, depuis quand au niveau actuel, scores et ressentis.
// Fonction pure : le serveur réunit les données, l'écran affiche « déjà fait N× » et le détail.

export type RessentiHistorique = "FACILE" | "MOYEN" | "DIFFICILE";

/** Séance terminée : son jour (heure de Paris) et les exercices retenus. */
export interface SeancePourHistorique {
  jour: string;
  exercices: { exerciceId: string; niveau: number }[];
}

/** Réalisation à la maison (seules celles marquées « fait » comptent). */
export interface RealisationPourHistorique {
  exerciceId: string;
  jour: string;
  fait: boolean;
  ressenti: RessentiHistorique | null;
  score: number | null;
  scoreMax: number | null;
}

export interface HistoriqueExercice {
  /** Nombre de séances au cabinet où l'exercice a été fait. */
  seances: number;
  /** Jour de la dernière séance où il a été fait. */
  derniereSeance: string | null;
  /** Niveau de la dernière séance, et jour depuis lequel il est à ce niveau. */
  niveau: number | null;
  niveauDepuis: string | null;
  /** Nombre de fois fait à la maison. */
  maison: number;
  derniereMaison: string | null;
  /** Score moyen (part de 0 à 1) et dernier score, à la maison. */
  scoreMoyen: number | null;
  dernierScore: { score: number; sur: number } | null;
  ressentis: Record<RessentiHistorique, number>;
}

/** Total des fois (séance + maison) : ce que résume « déjà fait N× ». */
export const totalFois = (h: HistoriqueExercice | undefined) => (h ? h.seances + h.maison : 0);

function vide(): HistoriqueExercice {
  return {
    seances: 0,
    derniereSeance: null,
    niveau: null,
    niveauDepuis: null,
    maison: 0,
    derniereMaison: null,
    scoreMoyen: null,
    dernierScore: null,
    ressentis: { FACILE: 0, MOYEN: 0, DIFFICILE: 0 },
  };
}

export function historiqueExercices(
  seances: readonly SeancePourHistorique[],
  realisations: readonly RealisationPourHistorique[],
): Record<string, HistoriqueExercice> {
  const parExercice: Record<string, HistoriqueExercice> = {};
  const de = (id: string) => (parExercice[id] ??= vide());

  // Séances, de la plus ancienne à la plus récente : le niveau « depuis » repart à chaque
  // changement de niveau.
  for (const s of [...seances].sort((a, b) => a.jour.localeCompare(b.jour))) {
    for (const e of s.exercices) {
      const h = de(e.exerciceId);
      h.seances += 1;
      h.derniereSeance = s.jour;
      if (h.niveau !== e.niveau) h.niveauDepuis = s.jour;
      h.niveau = e.niveau;
    }
  }

  const scores: Record<string, number[]> = {};
  for (const r of [...realisations]
    .filter((r) => r.fait)
    .sort((a, b) => a.jour.localeCompare(b.jour))) {
    const h = de(r.exerciceId);
    h.maison += 1;
    h.derniereMaison = r.jour;
    if (r.ressenti) h.ressentis[r.ressenti] += 1;
    if (r.score !== null && r.scoreMax) {
      (scores[r.exerciceId] ??= []).push(r.score / r.scoreMax);
      h.dernierScore = { score: r.score, sur: r.scoreMax };
    }
  }
  for (const [id, liste] of Object.entries(scores)) {
    const h = de(id);
    h.scoreMoyen = liste.reduce((a, b) => a + b, 0) / liste.length;
  }
  return parExercice;
}
