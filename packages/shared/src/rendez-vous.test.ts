import { describe, expect, it } from "vitest";
import {
  ajouterMois,
  chevauchent,
  choixProchaineSeance,
  creneauSchema,
  delaiAvant,
  ecrireDuree,
  lireDuree,
  heureRendezVousAcceptee,
  instantLocal,
  joursDeLaSemaine,
  jourRendezVousAccepte,
  plageGrille,
} from "./rendez-vous.ts";
import { heureLocale } from "./notifications.ts";
import { lundiDe } from "./progres.ts";

describe("rendez-vous", () => {
  it("créneau : date réelle, heure HH:MM, durée de 15 min à 3 h", () => {
    const ok = { date: "2026-12-23", heure: "17:00", dureeMinutes: 30 };
    expect(creneauSchema.safeParse(ok).success).toBe(true);
    expect(creneauSchema.safeParse({ ...ok, date: "2026-02-30" }).success).toBe(false);
    expect(creneauSchema.safeParse({ ...ok, heure: "25:00" }).success).toBe(false);
    expect(creneauSchema.safeParse({ ...ok, heure: "9:00" }).success).toBe(false);
    expect(creneauSchema.safeParse({ ...ok, dureeMinutes: 5 }).success).toBe(false);
  });

  it("heure de Paris ↔ instant, en hiver comme en été", () => {
    expect(instantLocal("2026-12-23", "17:00").toISOString()).toBe("2026-12-23T16:00:00.000Z");
    expect(instantLocal("2027-07-01", "17:00").toISOString()).toBe("2027-07-01T15:00:00.000Z");
    // Jour du passage à l'heure d'été (28 mars 2027).
    expect(instantLocal("2027-03-28", "10:00").toISOString()).toBe("2027-03-28T08:00:00.000Z");
    expect(heureLocale(new Date("2027-07-01T15:00:00Z"))).toBe("17:00");
  });

  it("jour : d'aujourd'hui à un an ; heure : entre 7 h et 21 h", () => {
    expect(jourRendezVousAccepte("2026-12-01", "2026-12-01")).toBe(true);
    expect(jourRendezVousAccepte("2026-11-30", "2026-12-01")).toBe(false);
    expect(jourRendezVousAccepte("2027-12-03", "2026-12-01")).toBe(false);
    expect(heureRendezVousAcceptee("07:00", 30)).toBe(true);
    expect(heureRendezVousAcceptee("06:45", 30)).toBe(false);
    expect(heureRendezVousAcceptee("20:30", 30)).toBe(true);
    expect(heureRendezVousAcceptee("20:45", 30)).toBe(false);
  });

  it("chevauchement : bord à bord, ça passe ; sinon refus", () => {
    const a = { debut: new Date("2026-12-23T16:00:00Z"), dureeMinutes: 30 };
    expect(chevauchent(a, { debut: new Date("2026-12-23T16:30:00Z"), dureeMinutes: 30 })).toBe(
      false,
    );
    expect(chevauchent(a, { debut: new Date("2026-12-23T16:15:00Z"), dureeMinutes: 30 })).toBe(
      true,
    );
    expect(chevauchent(a, { debut: new Date("2026-12-23T15:00:00Z"), dureeMinutes: 90 })).toBe(
      true,
    );
  });

  it("semaine : lundi → dimanche", () => {
    expect(lundiDe("2026-12-31")).toBe("2026-12-28");
    expect(lundiDe("2026-12-28")).toBe("2026-12-28");
    expect(lundiDe("2027-01-03")).toBe("2026-12-28");
    expect(joursDeLaSemaine("2026-12-28").at(-1)).toBe("2027-01-03");
  });

  it("choix rapides : 1 semaine, 2 semaines, 1 mois (fin de mois gérée)", () => {
    expect(choixProchaineSeance("2026-12-01").map((c) => c.date)).toEqual([
      "2026-12-08",
      "2026-12-15",
      "2027-01-01",
    ]);
    expect(ajouterMois("2027-01-31", 1)).toBe("2027-02-28");
  });

  it("délai lisible", () => {
    expect(delaiAvant("2026-12-01", "2026-12-01")).toEqual({ unite: "aujourdhui", n: 0 });
    expect(delaiAvant("2026-12-02", "2026-12-01")).toEqual({ unite: "demain", n: 1 });
    expect(delaiAvant("2026-12-08", "2026-12-01")).toEqual({ unite: "jours", n: 7 });
    expect(delaiAvant("2026-12-22", "2026-12-01")).toEqual({ unite: "semaines", n: 3 });
  });

  it("grille : 8 h → 20 h, élargie si un rendez-vous déborde", () => {
    expect(plageGrille([])).toEqual({ debut: 480, fin: 1200 });
    expect(plageGrille([{ heure: "07:30", dureeMinutes: 30 }])).toEqual({ debut: 420, fin: 1200 });
    expect(plageGrille([{ heure: "19:45", dureeMinutes: 45 }])).toEqual({ debut: 480, fin: 1260 });
  });

  it("durée saisie au clavier : 45, 1h, 1 h 30, 1h10, 1:30", () => {
    expect(lireDuree("45")).toBe(45);
    expect(lireDuree("45 min")).toBe(45);
    expect(lireDuree("1h")).toBe(60);
    expect(lireDuree("1 h 30")).toBe(90);
    expect(lireDuree("1h10")).toBe(70);
    expect(lireDuree("1:30")).toBe(90);
    expect(lireDuree("2 H")).toBe(120);
    expect(lireDuree("1h75")).toBeNull();
    expect(lireDuree("bientôt")).toBeNull();
    expect(lireDuree("")).toBeNull();
    expect(ecrireDuree(45)).toBe("45 min");
    expect(ecrireDuree(60)).toBe("1 h");
    expect(ecrireDuree(70)).toBe("1 h 10");
  });
});
