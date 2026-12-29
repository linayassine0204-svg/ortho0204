import { z } from "zod";
import { FUSEAU_PROGRAMME } from "./programme.ts";

// Agenda : rendez-vous pris par l'orthophoniste. Le prochain rendez-vous d'un patient
// est la « prochaine séance » : le programme à la maison est une semaine type répétée
// jusqu'à cette date (séances chaque semaine, toutes les 2 semaines ou chaque mois).

/** Durées proposées (minutes). */
export const DUREES_RENDEZ_VOUS = [30, 45, 60] as const;
export const DUREE_RENDEZ_VOUS_DEFAUT = 30;
export const HEURE_RENDEZ_VOUS_DEFAUT = "17:00";
/** Au plus un an à l'avance. */
export const RENDEZ_VOUS_MAX_JOURS = 366;
/** Plage horaire acceptée : 7 h → 21 h (fin du rendez-vous comprise). */
export const HEURE_MIN = 7 * 60;
export const HEURE_MAX = 21 * 60;
/** Grille de l'agenda : 8 h → 20 h, élargie si un rendez-vous déborde. */
export const GRILLE_DEBUT = 8 * 60;
export const GRILLE_FIN = 20 * 60;

function dateValide(d: string): boolean {
  const t = Date.parse(`${d}T12:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}

export const dateIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(dateValide);
const heure = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** Un créneau : jour, heure (heure de Paris), durée. */
export const creneauSchema = z.object({
  date: dateIso,
  heure,
  dureeMinutes: z.number().int().min(15).max(180),
});
export type Creneau = z.infer<typeof creneauSchema>;

/** POST /api/rendez-vous */
export const nouveauRendezVousSchema = creneauSchema.extend({ patientId: z.string().min(1) });
/** PATCH /api/rendez-vous/:id */
export const deplacerRendezVousSchema = creneauSchema;
/** GET /api/agenda?semaine=AAAA-MM-JJ (n'importe quel jour de la semaine) */
export const semaineAgendaSchema = z.object({ semaine: dateIso.optional() });
/** POST …/seances/:seanceId/terminer — on peut prendre le prochain rendez-vous en même temps. */
export const finSeanceSchema = z.object({ rendezVous: creneauSchema.optional() });

export function ajouterJours(date: string, n: number): string {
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

/** Les 7 dates (lundi → dimanche) de la semaine qui commence ce lundi. */
export function joursDeLaSemaine(lundi: string): string[] {
  return Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
}

/** Choix rapides proposés à la fin de la séance : dans 1 semaine, 2 semaines, 1 mois. */
export function choixProchaineSeance(aujourdhui: string) {
  return [
    { cle: "semaine", date: ajouterJours(aujourdhui, 7) },
    { cle: "deuxSemaines", date: ajouterJours(aujourdhui, 14) },
    { cle: "mois", date: ajouterMois(aujourdhui, 1) },
  ] as const;
}

/** « HH:MM » → minutes depuis minuit. */
export const minutesDe = (h: string): number => {
  const [hh, mm] = h.split(":").map(Number) as [number, number];
  return hh * 60 + mm;
};

/** Minutes depuis minuit → « HH:MM ». */
export const heureDe = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Décalage (minutes) du fuseau par rapport à UTC à cet instant (Paris : +60 ou +120). */
function decalage(instant: Date, fuseau: string): number {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: fuseau,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const v = (t: string) => Number(p.find((x) => x.type === t)?.value);
  const local = Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute"));
  return Math.round((local - Math.floor(instant.getTime() / 60_000) * 60_000) / 60_000);
}

/** Jour et heure de Paris → instant (gère l'heure d'été). */
export function instantLocal(date: string, h: string, fuseau = FUSEAU_PROGRAMME): Date {
  const [a, m, j] = date.split("-").map(Number) as [number, number, number];
  const naif = Date.UTC(a, m - 1, j) + minutesDe(h) * 60_000;
  let instant = new Date(naif - decalage(new Date(naif), fuseau) * 60_000);
  instant = new Date(naif - decalage(instant, fuseau) * 60_000);
  return instant;
}

/** Jour acceptable pour un rendez-vous : d'aujourd'hui à un an. */
export function jourRendezVousAccepte(date: string, aujourdhui: string): boolean {
  return date >= aujourdhui && date <= ajouterJours(aujourdhui, RENDEZ_VOUS_MAX_JOURS);
}

/** Heure acceptable : le rendez-vous tient entre 7 h et 21 h. */
export function heureRendezVousAcceptee(h: string, dureeMinutes: number): boolean {
  const debut = minutesDe(h);
  return debut >= HEURE_MIN && debut + dureeMinutes <= HEURE_MAX;
}

/** Deux créneaux [début, début + durée[ se chevauchent. */
export function chevauchent(
  a: { debut: Date; dureeMinutes: number },
  b: { debut: Date; dureeMinutes: number },
): boolean {
  const finA = a.debut.getTime() + a.dureeMinutes * 60_000;
  const finB = b.debut.getTime() + b.dureeMinutes * 60_000;
  return a.debut.getTime() < finB && b.debut.getTime() < finA;
}

/** Nombre de jours d'aujourd'hui à la date (0 si passée). */
export function joursAvant(date: string, aujourdhui: string): number {
  const ms = Date.parse(`${date}T12:00:00Z`) - Date.parse(`${aujourdhui}T12:00:00Z`);
  return Math.max(0, Math.round(ms / 86_400_000));
}

/** Délai lisible : 0 → aujourd'hui ; 1 → demain ; < 14 → N jours ; sinon N semaines. */
export function delaiAvant(
  date: string,
  aujourdhui: string,
): { unite: "aujourdhui" | "demain" | "jours" | "semaines"; n: number } {
  const n = joursAvant(date, aujourdhui);
  if (n === 0) return { unite: "aujourdhui", n };
  if (n === 1) return { unite: "demain", n };
  if (n < 14) return { unite: "jours", n };
  return { unite: "semaines", n: Math.round(n / 7) };
}

/** Plage de la grille (minutes) : 8 h → 20 h, élargie à l'heure pleine pour tout montrer. */
export function plageGrille(creneaux: { heure: string; dureeMinutes: number }[]) {
  let debut = GRILLE_DEBUT;
  let fin = GRILLE_FIN;
  for (const c of creneaux) {
    debut = Math.min(debut, Math.floor(minutesDe(c.heure) / 60) * 60);
    fin = Math.max(fin, Math.ceil((minutesDe(c.heure) + c.dureeMinutes) / 60) * 60);
  }
  return { debut, fin };
}

/**
 * Durée saisie au clavier → minutes : « 45 », « 45 min », « 1h », « 1 h 30 », « 1h10 »,
 * « 1:30 », « 2 h ». null si illisible.
 */
export function lireDuree(texte: string): number | null {
  const t = texte.trim().toLowerCase().replace(/\s+/g, "");
  if (!t) return null;
  const minutesSeules = /^(\d{1,3})(m|mn|min|minutes?)?$/.exec(t);
  if (minutesSeules) return Number(minutesSeules[1]);
  const heures = /^(\d{1,2})(?:h|:)(\d{1,2})?(?:m|mn|min)?$/.exec(t);
  if (heures) {
    const m = Number(heures[2] ?? 0);
    if (m >= 60) return null;
    return Number(heures[1]) * 60 + m;
  }
  return null;
}

/** Minutes → « 45 min », « 1 h », « 1 h 30 ». */
export function ecrireDuree(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}
