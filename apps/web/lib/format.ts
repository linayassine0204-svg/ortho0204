import { t } from "@app/shared";

/** Date au format français (jj/mm/aaaa). Les dates de naissance sont en UTC. */
export function dateFr(date: Date | string): string {
  return new Date(date).toLocaleDateString("fr-FR", { timeZone: "UTC" });
}

/** Jour d'un instant (envoi, lecture) au format français, heure de Paris. */
export function jourFr(instant: Date | string): string {
  return new Date(instant).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
}

/** Âge affiché : « 1 an », « 7 ans ». */
export function libelleAge(age: number): string {
  return t(age > 1 ? "web.patients.ans" : "web.patients.an", { age });
}

/** Taille de fichier lisible (Ko, Mo). */
export function taille(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

/** Date AAAA-MM-JJ en clair : « mardi 23 décembre » (avec l'année si ce n'est pas celle de `reference`). */
export function dateLongue(iso: string, reference?: string): string {
  const memeAnnee = !reference || reference.slice(0, 4) === iso.slice(0, 4);
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(memeAnnee ? {} : { year: "numeric" }),
  });
}

/** Date AAAA-MM-JJ courte : « mar. 23/12 ». */
export function dateCourte(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  const jour = d.toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "short" });
  const jj = iso.slice(8, 10);
  const mm = iso.slice(5, 7);
  return `${jour} ${jj}/${mm}`;
}

/** Heure « HH:MM » lisible : « 17 h », « 9 h 30 ». */
export function heureFr(hhmm: string): string {
  const [h, m] = hhmm.split(":");
  return m === "00" ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}
