import { z } from "zod";
import { t, type TranslationKey } from "./i18n.ts";
import { FUSEAU_PROGRAMME, JOURS, jourLocal, type Jour } from "./programme.ts";

// Notifications (push mobile, e-mails) : au bon moment, SANS donnée de santé.
// - Les textes sont NEUTRES et fixes : les fonctions ci-dessous ne reçoivent aucune donnée du
//   patient (ni prénom, ni pathologie, ni contenu de message) — seulement le type et un lien.
// - Le métier n'y figure pas non plus (il révélerait un suivi de santé).
// - Les préférences de chacun sont respectées ; tout peut être coupé.

export const TYPES_NOTIFICATION = [
  "RAPPEL",
  "CONSEIL",
  "MESSAGE",
  "INVITATION",
  "ALERTE_INACTIVITE",
] as const;
export type TypeNotification = (typeof TYPES_NOTIFICATION)[number];
export type CanalNotification = "PUSH" | "EMAIL";

/** Ce qui part en push. */
export const TYPES_PUSH = ["RAPPEL", "CONSEIL", "MESSAGE"] as const;
export type TypePush = (typeof TYPES_PUSH)[number];
/** Ce qui part par e-mail (jamais un message : seulement son existence, en push). */
export const TYPES_EMAIL = ["INVITATION", "CONSEIL", "RAPPEL", "ALERTE_INACTIVITE"] as const;
export type TypeEmail = (typeof TYPES_EMAIL)[number];

export interface TextePush {
  titre: string;
  corps: string;
}

export interface TexteEmail {
  sujet: string;
  texte: string;
}

const N = "notifications";
const cle = (k: string) => k as TranslationKey;

/** Texte d'une notification push : fixe et neutre (aucun paramètre possible). */
export function textePush(type: TypePush): TextePush {
  return { titre: t(cle(`${N}.push.${type}.titre`)), corps: t(cle(`${N}.push.${type}.corps`)) };
}

/** Texte d'un e-mail : neutre, avec seulement un lien vers l'application ou le site. */
export function texteEmail(type: TypeEmail, lien: string): TexteEmail {
  return {
    sujet: t(cle(`${N}.email.${type}.sujet`)),
    texte: [t(cle(`${N}.email.${type}.texte`)), "", lien, "", t(cle(`${N}.email.pied`))].join("\n"),
  };
}

// ─── Préférences ────────────────────────────────────────────────────────────

export interface Preferences {
  toutCouper: boolean;
  rappelJours: Jour[];
  /** HH:MM, heure de Paris. */
  rappelHeure: string | null;
  pushConseils: boolean;
  pushMessages: boolean;
  emails: boolean;
  alertesInactivite: boolean;
}

/** Sans réglage : pas de rappel (la famille choisit jour et heure), le reste activé. */
export const PREFERENCES_PAR_DEFAUT: Preferences = {
  toutCouper: false,
  rappelJours: [],
  rappelHeure: null,
  pushConseils: true,
  pushMessages: true,
  emails: true,
  alertesInactivite: true,
};

/** Ce type d'envoi, sur ce canal, est-il permis par les préférences ? */
export function permisParPreferences(
  p: Preferences,
  type: TypeNotification,
  canal: CanalNotification,
): boolean {
  // L'invitation crée le compte : elle part toujours (et seulement par e-mail).
  if (type === "INVITATION") return canal === "EMAIL";
  if (p.toutCouper) return false;
  switch (type) {
    case "RAPPEL":
      if (p.rappelJours.length === 0 || p.rappelHeure === null) return false;
      return canal === "PUSH" || p.emails;
    case "CONSEIL":
      return canal === "PUSH" ? p.pushConseils : p.emails;
    case "MESSAGE":
      // Le contenu d'un message ne part jamais par e-mail.
      return canal === "PUSH" && p.pushMessages;
    case "ALERTE_INACTIVITE":
      return canal === "EMAIL" && p.emails && p.alertesInactivite;
    default:
      return false;
  }
}

// ─── Planification des rappels ──────────────────────────────────────────────

/** Fenêtre après l'heure choisie pendant laquelle un rappel peut encore partir. */
export const FENETRE_RAPPEL_MINUTES = 120;

/** Heure locale (HH:MM) d'un instant, heure de Paris. */
export function heureLocale(instant: Date, fuseau = FUSEAU_PROGRAMME): string {
  const parties = new Intl.DateTimeFormat("fr-FR", {
    timeZone: fuseau,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const val = (type: string) => parties.find((p) => p.type === type)?.value ?? "00";
  return `${val("hour")}:${val("minute")}`;
}

const enMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/**
 * Rappel dû maintenant ? Renvoie le jour (AAAA-MM-JJ) du rappel, ou null.
 * Dû si : aujourd'hui fait partie des jours choisis, l'heure choisie est passée, et on est
 * encore dans la fenêtre (un rappel très en retard ne part plus). Un rappel par jour au plus
 * (la file d'envois refuse les doublons sur ce jour).
 */
export function rappelDu(p: Preferences, maintenant: Date): string | null {
  if (p.toutCouper || !p.rappelHeure || p.rappelJours.length === 0) return null;
  const { date, jour } = jourLocal(maintenant);
  if (!p.rappelJours.includes(jour)) return null;
  const ecart = enMinutes(heureLocale(maintenant)) - enMinutes(p.rappelHeure);
  return ecart >= 0 && ecart < FENETRE_RAPPEL_MINUTES ? date : null;
}

// ─── Formats de l'API ───────────────────────────────────────────────────────

export const HEURE_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/** PUT /api/notifications/preferences (champs envoyés seulement). */
export const preferencesSchema = z
  .object({
    toutCouper: z.boolean(),
    rappelJours: z
      .array(z.enum(JOURS))
      .max(7)
      .transform((l) => JOURS.filter((j) => l.includes(j))),
    rappelHeure: z.string().regex(HEURE_REGEX).nullable(),
    pushConseils: z.boolean(),
    pushMessages: z.boolean(),
    emails: z.boolean(),
    alertesInactivite: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export type ModificationPreferences = z.infer<typeof preferencesSchema>;

/** Jeton de push Expo (téléphone). */
export const appareilSchema = z.object({
  jeton: z.string().regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/),
});
