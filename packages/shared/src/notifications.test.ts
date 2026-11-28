import { describe, expect, it } from "vitest";
import { motsNormalises } from "./bibliotheque.ts";
import { createTranslator, messagesFr } from "./i18n.ts";
import {
  PREFERENCES_PAR_DEFAUT,
  TYPES_EMAIL,
  TYPES_PUSH,
  appareilSchema,
  heureLocale,
  permisParPreferences,
  preferencesSchema,
  rappelDu,
  texteEmail,
  textePush,
  type Preferences,
} from "./notifications.ts";

// Notifications : textes neutres (aucun prénom, aucune pathologie, aucun contenu, pas même le
// métier), préférences respectées, planification des rappels.

/** Prénoms et nom de famille du seed (comparés comme des mots entiers). */
const PRENOMS = ["Léa", "Tom", "Paul", "Julie", "Nadia", "Marc", "Alice", "Exemple"];
/** Pathologies de la bibliothèque, métier, contenu de soin (cherchés partout). */
const INTERDITS = [
  "Langage",
  "Articulation",
  "parole",
  "Bégaiement",
  "Voix",
  "Déglutition",
  "Cognition",
  "dyslexie",
  "pathologie",
  "orthophon",
  "logopéd",
  "séance",
];

const tousLesTextes = () => [
  ...TYPES_PUSH.flatMap((type) => Object.values(textePush(type))),
  ...TYPES_EMAIL.flatMap((type) => Object.values(texteEmail(type, "https://exemple.test/lien"))),
];

describe("textes neutres", () => {
  it("aucun prénom, aucune pathologie, aucun métier dans les notifications et e-mails", () => {
    for (const texte of tousLesTextes()) {
      const mots = motsNormalises(texte);
      for (const prenom of PRENOMS) {
        expect(mots, `« ${prenom} » dans « ${texte} »`).not.toContain(motsNormalises(prenom)[0]);
      }
      for (const mot of INTERDITS) {
        expect(texte.toLowerCase(), `« ${mot} » dans « ${texte} »`).not.toContain(
          mot.toLowerCase(),
        );
      }
    }
  });

  it("le métier ne s'y glisse pas, même renommé (« logopédiste »)", () => {
    const logo = createTranslator({
      ...messagesFr,
      terme: {
        professionnel: "logopédiste",
        professionnelMajuscule: "Logopédiste",
        professionnels: "logopédistes",
        discipline: "logopédie",
      },
    });
    const n = messagesFr.notifications;
    for (const k of Object.keys(n.push) as (keyof typeof n.push)[]) {
      expect(logo(`notifications.push.${k}.corps`)).not.toMatch(/logop/i);
    }
    expect(JSON.stringify(n)).not.toContain("{{");
  });

  it("textes attendus, et l'e-mail ne contient que le lien comme information variable", () => {
    expect(textePush("MESSAGE")).toEqual({
      titre: "Nouveau message",
      corps: "Vous avez un nouveau message.",
    });
    expect(textePush("RAPPEL").corps).toBe("C'est l'heure des exercices.");
    const e = texteEmail("INVITATION", "https://exemple.test/invitation#jeton");
    expect(e.sujet).toBe("Votre invitation");
    expect(e.texte).toContain("https://exemple.test/invitation#jeton");
    // Même texte quel que soit le lien : rien d'autre ne varie.
    expect(texteEmail("CONSEIL", "A").texte.replace("A", "B")).toBe(
      texteEmail("CONSEIL", "B").texte,
    );
  });
});

describe("préférences", () => {
  const p = (autres: Partial<Preferences>): Preferences => ({
    ...PREFERENCES_PAR_DEFAUT,
    ...autres,
  });
  const rappels = { rappelJours: ["LUNDI" as const], rappelHeure: "18:00" };

  it("par défaut : conseils et messages en push, conseils par e-mail ; pas de rappel", () => {
    expect(permisParPreferences(PREFERENCES_PAR_DEFAUT, "CONSEIL", "PUSH")).toBe(true);
    expect(permisParPreferences(PREFERENCES_PAR_DEFAUT, "MESSAGE", "PUSH")).toBe(true);
    expect(permisParPreferences(PREFERENCES_PAR_DEFAUT, "CONSEIL", "EMAIL")).toBe(true);
    expect(permisParPreferences(PREFERENCES_PAR_DEFAUT, "RAPPEL", "PUSH")).toBe(false);
  });

  it("tout couper arrête tout, sauf l'invitation (qui crée le compte)", () => {
    const coupe = p({ toutCouper: true, ...rappels });
    for (const type of ["RAPPEL", "CONSEIL", "MESSAGE", "ALERTE_INACTIVITE"] as const) {
      for (const canal of ["PUSH", "EMAIL"] as const) {
        expect(permisParPreferences(coupe, type, canal)).toBe(false);
      }
    }
    expect(permisParPreferences(coupe, "INVITATION", "EMAIL")).toBe(true);
  });

  it("chaque réglage est respecté ; un message ne part jamais par e-mail", () => {
    expect(permisParPreferences(p({ pushMessages: false }), "MESSAGE", "PUSH")).toBe(false);
    expect(permisParPreferences(p({}), "MESSAGE", "EMAIL")).toBe(false);
    expect(permisParPreferences(p({ pushConseils: false }), "CONSEIL", "PUSH")).toBe(false);
    expect(permisParPreferences(p({ emails: false }), "CONSEIL", "EMAIL")).toBe(false);
    expect(permisParPreferences(p({ ...rappels, emails: false }), "RAPPEL", "EMAIL")).toBe(false);
    expect(permisParPreferences(p(rappels), "RAPPEL", "PUSH")).toBe(true);
    expect(
      permisParPreferences(p({ alertesInactivite: false }), "ALERTE_INACTIVITE", "EMAIL"),
    ).toBe(false);
    expect(permisParPreferences(p({}), "ALERTE_INACTIVITE", "PUSH")).toBe(false);
  });
});

describe("planification des rappels (heure de Paris)", () => {
  // Lundi 23 novembre 2026, heure d'hiver : Paris = UTC + 1.
  const a = (heureUtc: string) => new Date(`2026-11-23T${heureUtc}:00Z`);
  const prefs: Preferences = {
    ...PREFERENCES_PAR_DEFAUT,
    rappelJours: ["LUNDI", "JEUDI"],
    rappelHeure: "18:00",
  };

  it("dû à partir de l'heure choisie, le jour choisi, pendant la fenêtre", () => {
    expect(heureLocale(a("17:00"))).toBe("18:00");
    expect(rappelDu(prefs, a("16:59"))).toBeNull();
    expect(rappelDu(prefs, a("17:00"))).toBe("2026-11-23");
    expect(rappelDu(prefs, a("18:59"))).toBe("2026-11-23");
    // Trop tard (plus de 2 h après) : on ne rappelle plus.
    expect(rappelDu(prefs, a("19:00"))).toBeNull();
  });

  it("pas un autre jour, pas sans heure, pas si tout est coupé", () => {
    expect(rappelDu(prefs, new Date("2026-11-24T17:30:00Z"))).toBeNull(); // mardi
    expect(rappelDu({ ...prefs, rappelHeure: null }, a("17:30"))).toBeNull();
    expect(rappelDu({ ...prefs, toutCouper: true }, a("17:30"))).toBeNull();
  });

  it("heure d'été : Paris = UTC + 2", () => {
    const juin = { ...prefs, rappelJours: ["LUNDI" as const] };
    expect(rappelDu(juin, new Date("2026-06-22T16:00:00Z"))).toBe("2026-06-22");
  });
});

describe("formats", () => {
  it("heure HH:MM, jours connus ; jeton Expo valide", () => {
    expect(preferencesSchema.safeParse({ rappelHeure: "25:00" }).success).toBe(false);
    expect(preferencesSchema.parse({ rappelJours: ["JEUDI", "LUNDI"] })).toEqual({
      rappelJours: ["LUNDI", "JEUDI"],
    });
    expect(appareilSchema.safeParse({ jeton: "ExponentPushToken[abcdefghij123]" }).success).toBe(
      true,
    );
    expect(appareilSchema.safeParse({ jeton: "https://autre-service.test" }).success).toBe(false);
  });
});
