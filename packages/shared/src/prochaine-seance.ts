import { z } from "zod";
import { joursEntre, realisationsPrevues } from "./seance.ts";
import type { Jour } from "./programme.ts";

// Prochaine séance : l'orthophoniste la fixe (fin de séance, ou écran Programme).
// Le programme à la maison est une « semaine type » répétée jusqu'à cette date,
// que les séances soient chaque semaine, toutes les 2 semaines ou chaque mois.

/** Au plus un an à l'avance. */
export const PROCHAINE_SEANCE_MAX_JOURS = 366;

const dateIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && dateValide(d));

function dateValide(d: string): boolean {
  return new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;
}

/** PUT /api/patients/:id/prochaine-seance — null pour effacer. */
export const prochaineSeanceSchema = z.object({ date: dateIso.nullable() });

/** POST …/seances/:seanceId/terminer — on peut fixer la prochaine séance en même temps. */
export const finSeanceSchema = z.object({ prochaineSeance: dateIso.nullable().optional() });
export type ProchaineSeance = z.infer<typeof prochaineSeanceSchema>;

function ajouterJours(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Même jour du mois suivant (ou le dernier jour du mois s'il n'existe pas : 31 → 30). */
export function ajouterMois(date: string, n: number): string {
  const [a, m, j] = date.split("-").map(Number) as [number, number, number];
  const dernier = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + n, Math.min(j, dernier), 12)).toISOString().slice(0, 10);
}

/** Choix rapides proposés : dans 1 semaine, 2 semaines, 1 mois. */
export function choixProchaineSeance(aujourdhui: string) {
  return [
    { cle: "semaine", date: ajouterJours(aujourdhui, 7) },
    { cle: "deuxSemaines", date: ajouterJours(aujourdhui, 14) },
    { cle: "mois", date: ajouterMois(aujourdhui, 1) },
  ] as const;
}

/** Date acceptée : à partir de demain, et au plus un an à l'avance. */
export function prochaineSeanceAcceptee(date: string, aujourdhui: string): boolean {
  return date > aujourdhui && date <= ajouterJours(aujourdhui, PROCHAINE_SEANCE_MAX_JOURS);
}

/** Nombre de jours d'aujourd'hui à la date (0 si passée). */
export function joursAvant(date: string, aujourdhui: string): number {
  const ms = Date.parse(`${date}T12:00:00Z`) - Date.parse(`${aujourdhui}T12:00:00Z`);
  return Math.max(0, Math.round(ms / 86_400_000));
}

/** Délai lisible : 1 → « demain » ; < 14 → N jours ; sinon N semaines (arrondi). */
export function delaiAvant(
  date: string,
  aujourdhui: string,
): { unite: "demain" | "jours" | "semaines"; n: number } {
  const n = joursAvant(date, aujourdhui);
  if (n <= 1) return { unite: "demain", n };
  if (n < 14) return { unite: "jours", n };
  return { unite: "semaines", n: Math.round(n / 7) };
}

/**
 * Combien de fois l'exercice sera fait d'aujourd'hui (compris) à la prochaine séance
 * (exclue) : jours cochés comptés un par un, sinon N fois par semaine au prorata.
 */
export function foisJusquA(
  element: { foisParSemaine: number; jours: readonly Jour[] },
  aujourdhui: string,
  jusquAu: string,
): number {
  return realisationsPrevues(element, joursEntre(aujourdhui, jusquAu));
}
