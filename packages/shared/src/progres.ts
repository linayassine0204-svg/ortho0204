import { z } from "zod";
import { jourDeDate, JOURS, type Jour } from "./programme.ts";
import type { Ressenti } from "./realisation.ts";
import { joursEntre, realisationsPrevues } from "./seance.ts";

// Progrès à la maison : chiffres pour l'orthophoniste, qui les interprète.
// Fonctions PURES : aucune conclusion médicale, aucune comparaison entre patients.
// Les jours sont des dates AAAA-MM-JJ (heure de Paris). Aujourd'hui n'est pas compté
// (les exercices du jour ne sont peut-être pas encore faits) : chiffres arrêtés à hier.

export const PERIODES_PROGRES = [4, 6, 12] as const;
export type PeriodeProgres = (typeof PERIODES_PROGRES)[number];
export const PERIODE_PAR_DEFAUT: PeriodeProgres = 6;

/** Semaine « creuse » : moins de la moitié des exercices prévus ont été faits. */
export const SEUIL_SEMAINE_CREUSE = 0.5;
/** Alerte d'inactivité : nombre de jours par défaut (réglable par le cabinet). */
export const JOURS_ALERTE_PAR_DEFAUT = 10;

/** Valeur d'un ressenti pour la moyenne : 1 = facile, 2 = moyen, 3 = difficile. */
export const VALEUR_RESSENTI: Record<Ressenti, number> = { FACILE: 1, MOYEN: 2, DIFFICILE: 3 };

/** Version envoyée du programme : ce que la famille avait à faire à partir de ce jour. */
export interface VersionPourProgres {
  /** Jour de l'envoi (AAAA-MM-JJ). */
  depuis: string;
  elements: {
    elementId: string;
    foisParSemaine: number;
    jours: readonly Jour[];
  }[];
}

export interface RealisationPourProgres {
  elementId: string;
  /** Exercice (pour regrouper les scores). */
  exerciceId: string;
  titre: string;
  jour: string;
  fait: boolean;
  ressenti: Ressenti | null;
  score: number | null;
  scoreMax: number | null;
  /** Niveau au moment de la réalisation. */
  niveau: number | null;
}

export interface SemaineProgres {
  /** Lundi. */
  debut: string;
  /** Dimanche. */
  fin: string;
  faites: number;
  prevues: number;
  /** Faites / prévues (0 à 1), null si rien n'était prévu. */
  taux: number | null;
  /** Moins de la moitié des exercices prévus faits (affichée en ambre). */
  creuse: boolean;
}

export interface ScoreDansLeTemps {
  exerciceId: string;
  titre: string;
  niveau: number;
  /** Score moyen sur la période (part du « sur N », 0 à 1). */
  moyenne: number;
  nombre: number;
  /** Score moyen de chaque semaine de la période (null : aucune réalisation notée). */
  parSemaine: (number | null)[];
}

export interface Progres {
  periode: { debut: string; fin: string; semaines: number };
  faites: number;
  prevues: number;
  /** Taux de réalisation (0 à 1), null si rien n'était prévu. */
  taux: number | null;
  /** Ressenti moyen (1 = facile, 3 = difficile), null sans ressenti. */
  ressentiMoyen: number | null;
  ressentis: Record<Ressenti, number>;
  semaines: SemaineProgres[];
  scores: ScoreDansLeTemps[];
}

function ajouterJours(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lundi de la semaine qui contient ce jour. */
export function lundiDe(jour: string): string {
  return ajouterJours(jour, -JOURS.indexOf(jourDeDate(jour)));
}

/** Les `n` dernières semaines (lundi → dimanche), la semaine en cours comprise. */
export function semainesDeLaPeriode(aujourdhui: string, n: number) {
  const dernierLundi = lundiDe(aujourdhui);
  return Array.from({ length: n }, (_, i) => {
    const debut = ajouterJours(dernierLundi, (i - (n - 1)) * 7);
    return { debut, fin: ajouterJours(debut, 6) };
  });
}

/** Nombre de jours entre deux dates (b − a). */
export function joursEcoules(a: string, b: string): number {
  return Math.round(
    (new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000,
  );
}

/**
 * Exercices prévus sur une plage de jours [debut, avant[, selon la version du programme
 * en vigueur chaque jour (rien avant le premier envoi).
 */
export function prevuesEntre(
  versions: readonly VersionPourProgres[],
  debut: string,
  avant: string,
): number {
  const triees = [...versions].sort((a, b) => a.depuis.localeCompare(b.depuis));
  let total = 0;
  triees.forEach((v, i) => {
    const suivante = triees[i + 1]?.depuis;
    const de = v.depuis > debut ? v.depuis : debut;
    const a = suivante && suivante < avant ? suivante : avant;
    if (de >= a) return;
    const jours = joursEntre(de, a);
    for (const e of v.elements) total += realisationsPrevues(e, jours);
  });
  return total;
}

const taux = (faites: number, prevues: number) =>
  prevues > 0 ? Math.min(1, faites / prevues) : null;

/**
 * Progrès sur les `semaines` dernières semaines (semaine en cours comprise, jusqu'à hier) :
 * taux de réalisation, ressenti moyen, exercices faits par semaine (semaines creuses),
 * scores par exercice et par niveau, semaine après semaine.
 */
export function calculerProgres(entree: {
  versions: readonly VersionPourProgres[];
  realisations: readonly RealisationPourProgres[];
  aujourdhui: string;
  semaines: number;
}): Progres {
  const { aujourdhui } = entree;
  const cadre = semainesDeLaPeriode(aujourdhui, entree.semaines);
  const debut = cadre[0]?.debut ?? aujourdhui;
  const comptees = entree.realisations.filter((r) => r.jour >= debut && r.jour < aujourdhui);
  const faitesListe = comptees.filter((r) => r.fait);

  const semaines = cadre.map((s): SemaineProgres => {
    const avant = ajouterJours(s.fin, 1) < aujourdhui ? ajouterJours(s.fin, 1) : aujourdhui;
    const prevues = s.debut < avant ? prevuesEntre(entree.versions, s.debut, avant) : 0;
    const faites = faitesListe.filter((r) => r.jour >= s.debut && r.jour <= s.fin).length;
    return {
      ...s,
      faites,
      prevues,
      taux: taux(faites, prevues),
      creuse: prevues > 0 && faites < prevues * SEUIL_SEMAINE_CREUSE,
    };
  });

  const prevues = semaines.reduce((t, s) => t + s.prevues, 0);
  // Une semaine ne compte pas plus d'exercices faits que prévu (taux jamais > 100 %).
  const faitesPlafonnees = semaines.reduce((t, s) => t + Math.min(s.faites, s.prevues), 0);

  const ressentis: Record<Ressenti, number> = { FACILE: 0, MOYEN: 0, DIFFICILE: 0 };
  for (const r of faitesListe) if (r.ressenti) ressentis[r.ressenti] += 1;
  const nbRessentis = ressentis.FACILE + ressentis.MOYEN + ressentis.DIFFICILE;
  const ressentiMoyen =
    nbRessentis > 0
      ? (ressentis.FACILE * 1 + ressentis.MOYEN * 2 + ressentis.DIFFICILE * 3) / nbRessentis
      : null;

  return {
    periode: { debut, fin: ajouterJours(aujourdhui, -1), semaines: entree.semaines },
    faites: faitesListe.length,
    prevues,
    taux: taux(faitesPlafonnees, prevues),
    ressentiMoyen,
    ressentis,
    semaines,
    scores: scoresDansLeTemps(faitesListe, cadre),
  };
}

/** Scores moyens par exercice et par niveau, semaine après semaine. */
export function scoresDansLeTemps(
  realisations: readonly RealisationPourProgres[],
  semaines: readonly { debut: string; fin: string }[],
): ScoreDansLeTemps[] {
  const groupes = new Map<
    string,
    { titre: string; exerciceId: string; niveau: number; liste: RealisationPourProgres[] }
  >();
  for (const r of realisations) {
    if (!r.fait || r.score === null || !r.scoreMax || r.niveau === null) continue;
    const cle = `${r.exerciceId}\u0000${r.niveau}`;
    const g = groupes.get(cle) ?? {
      titre: r.titre,
      exerciceId: r.exerciceId,
      niveau: r.niveau,
      liste: [],
    };
    g.liste.push(r);
    groupes.set(cle, g);
  }
  const moyenne = (liste: readonly RealisationPourProgres[]) =>
    liste.length === 0
      ? null
      : liste.reduce((t, r) => t + (r.score ?? 0) / (r.scoreMax ?? 1), 0) / liste.length;
  return [...groupes.values()]
    .map((g) => ({
      exerciceId: g.exerciceId,
      titre: g.titre,
      niveau: g.niveau,
      moyenne: moyenne(g.liste) ?? 0,
      nombre: g.liste.length,
      parSemaine: semaines.map((s) =>
        moyenne(g.liste.filter((r) => r.jour >= s.debut && r.jour <= s.fin)),
      ),
    }))
    .sort((a, b) => a.titre.localeCompare(b.titre, "fr") || a.niveau - b.niveau);
}

// ─── Alerte d'inactivité ────────────────────────────────────────────────────

export interface AlerteInactivite {
  alerte: boolean;
  /** Jours depuis le dernier exercice fait (ou depuis l'envoi du programme). null : pas suivi. */
  jours: number | null;
}

/**
 * Alerte quand plus aucun exercice n'est fait à la maison depuis `seuil` jours ou plus.
 * Seulement pour un patient qui a reçu un programme (sinon rien n'était attendu). Le
 * décompte part du dernier exercice fait, ou, à défaut, du premier envoi du programme.
 */
export function alerteInactivite(entree: {
  /** Jour du dernier exercice FAIT (null : jamais). */
  derniereFaite: string | null;
  /** Jour du premier envoi du programme en cours (null : aucun programme envoyé). */
  programmeDepuis: string | null;
  aujourdhui: string;
  seuil: number;
}): AlerteInactivite {
  if (!entree.programmeDepuis) return { alerte: false, jours: null };
  const depuis = entree.derniereFaite ?? entree.programmeDepuis;
  const jours = Math.max(0, joursEcoules(depuis, entree.aujourdhui));
  return { alerte: jours >= entree.seuil, jours };
}

// ─── Formats ────────────────────────────────────────────────────────────────

/** ?semaines=4|6|12 (6 par défaut). */
export const periodeProgresSchema = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? PERIODE_PAR_DEFAUT : Number(v)),
  z.union([z.literal(4), z.literal(6), z.literal(12)]),
);

/** Réglage du cabinet : alerte après 1 à 90 jours sans exercice. */
export const joursAlerteSchema = z.coerce.number().int().min(1).max(90);
