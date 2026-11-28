import { describe, expect, it } from "vitest";
import {
  alerteInactivite,
  calculerProgres,
  joursEcoules,
  lundiDe,
  periodeProgresSchema,
  prevuesEntre,
  semainesDeLaPeriode,
  type RealisationPourProgres,
  type VersionPourProgres,
} from "./progres.ts";

// Progrès à la maison : taux de réalisation, semaines vides ou creuses, scores dans le
// temps, alertes d'inactivité, patient sans données. Données fictives.

// Mercredi 25 novembre 2026. Semaines : 2-8, 9-15, 16-22 et 23-29 novembre (en cours).
const AUJOURDHUI = "2026-11-25";

const versions: VersionPourProgres[] = [
  {
    depuis: "2026-10-01",
    elements: [
      { elementId: "a", foisParSemaine: 3, jours: ["LUNDI", "MERCREDI", "VENDREDI"] },
      { elementId: "b", foisParSemaine: 2, jours: [] },
    ],
  },
];

const r = (jour: string, autres: Partial<RealisationPourProgres> = {}): RealisationPourProgres => ({
  elementId: "a",
  exerciceId: "ex-a",
  titre: "Rimes",
  jour,
  fait: true,
  ressenti: "FACILE",
  score: null,
  scoreMax: null,
  niveau: 1,
  ...autres,
});

describe("semaines", () => {
  it("les N dernières semaines, du lundi au dimanche, semaine en cours comprise", () => {
    expect(lundiDe(AUJOURDHUI)).toBe("2026-11-23");
    expect(semainesDeLaPeriode(AUJOURDHUI, 4)).toEqual([
      { debut: "2026-11-02", fin: "2026-11-08" },
      { debut: "2026-11-09", fin: "2026-11-15" },
      { debut: "2026-11-16", fin: "2026-11-22" },
      { debut: "2026-11-23", fin: "2026-11-29" },
    ]);
    expect(semainesDeLaPeriode(AUJOURDHUI, 12)).toHaveLength(12);
    expect(joursEcoules("2026-11-14", AUJOURDHUI)).toBe(11);
  });

  it("exercices prévus selon la version envoyée en vigueur chaque jour", () => {
    const changement: VersionPourProgres[] = [
      { depuis: "2026-11-01", elements: [{ elementId: "a", foisParSemaine: 1, jours: ["LUNDI"] }] },
      { depuis: "2026-11-18", elements: [{ elementId: "b", foisParSemaine: 3, jours: [] }] },
    ];
    // Lundi 16 (version 1), puis 3 fois par semaine au prorata de 5 jours (version 2).
    expect(prevuesEntre(changement, "2026-11-16", "2026-11-23")).toBe(1 + 2);
    // Rien n'est prévu avant le premier envoi.
    expect(prevuesEntre(changement, "2026-10-20", "2026-10-27")).toBe(0);
  });
});

describe("calculerProgres", () => {
  const realisations = [
    // Semaine du 2 : tout est fait (5 sur 5).
    ...["2026-11-02", "2026-11-04", "2026-11-06"].map((j) => r(j)),
    r("2026-11-03", { elementId: "b" }),
    r("2026-11-05", { elementId: "b", ressenti: "DIFFICILE" }),
    // Semaine du 9 : rien (semaine vide).
    r("2026-11-11", { fait: false, ressenti: null }),
    // Semaine du 16 : 2 sur 5 (creuse).
    r("2026-11-16", { ressenti: "MOYEN" }),
    r("2026-11-20"),
    // Semaine en cours : lundi fait ; aujourd'hui n'est pas compté.
    r("2026-11-23"),
    r(AUJOURDHUI),
    // Avant la période : pas compté.
    r("2026-10-20"),
  ];

  it("exercices faits et prévus par semaine ; semaines vides et creuses en évidence", () => {
    const p = calculerProgres({ versions, realisations, aujourdhui: AUJOURDHUI, semaines: 4 });
    expect(p.semaines.map((s) => [s.debut, s.faites, s.prevues, s.creuse])).toEqual([
      ["2026-11-02", 5, 5, false],
      ["2026-11-09", 0, 5, true],
      ["2026-11-16", 2, 5, true],
      // Lundi et mardi seulement : A lundi (1) + B au prorata de 2 jours (1).
      ["2026-11-23", 1, 2, false],
    ]);
    expect(p.semaines[1]?.taux).toBe(0);
  });

  it("taux de réalisation et ressenti moyen sur la période (jusqu'à hier)", () => {
    const p = calculerProgres({ versions, realisations, aujourdhui: AUJOURDHUI, semaines: 4 });
    expect(p.periode).toEqual({ debut: "2026-11-02", fin: "2026-11-24", semaines: 4 });
    expect(p.faites).toBe(8);
    expect(p.prevues).toBe(17);
    expect(p.taux).toBeCloseTo(8 / 17);
    expect(p.ressentis).toEqual({ FACILE: 6, MOYEN: 1, DIFFICILE: 1 });
    expect(p.ressentiMoyen).toBeCloseTo((6 * 1 + 1 * 2 + 1 * 3) / 8);
  });

  it("un taux ne dépasse jamais 100 %", () => {
    const enTrop = [
      "2026-11-16",
      "2026-11-16",
      "2026-11-17",
      "2026-11-18",
      "2026-11-19",
      "2026-11-20",
      "2026-11-21",
    ].map((j) => r(j));
    const p = calculerProgres({
      versions: [
        {
          depuis: "2026-11-01",
          elements: [{ elementId: "a", foisParSemaine: 1, jours: ["LUNDI"] }],
        },
      ],
      realisations: enTrop,
      aujourdhui: "2026-11-23",
      semaines: 4,
    });
    expect(p.semaines.at(-2)).toMatchObject({ faites: 7, prevues: 1 });
    expect(p.taux).toBeLessThanOrEqual(1);
  });

  it("scores par exercice et par niveau, semaine après semaine", () => {
    const p = calculerProgres({
      versions,
      realisations: [
        r("2026-11-02", { score: 6, scoreMax: 10 }),
        r("2026-11-04", { score: 8, scoreMax: 10 }),
        r("2026-11-18", { score: 9, scoreMax: 10, niveau: 2 }),
        r("2026-11-19", { exerciceId: "ex-b", titre: "Lecture", score: 3, scoreMax: 5 }),
        r("2026-11-20", { score: null, scoreMax: null }), // sans score : ignoré
      ],
      aujourdhui: AUJOURDHUI,
      semaines: 4,
    });
    expect(p.scores.map((s) => [s.titre, s.niveau, s.nombre])).toEqual([
      ["Lecture", 1, 1],
      ["Rimes", 1, 2],
      ["Rimes", 2, 1],
    ]);
    const [, n1, n2] = p.scores;
    expect(n1?.moyenne).toBeCloseTo(0.7);
    expect(n1?.parSemaine).toEqual([expect.closeTo(0.7), null, null, null]);
    expect(n2?.parSemaine).toEqual([null, null, expect.closeTo(0.9), null]);
  });

  it("patient sans données : aucun chiffre inventé", () => {
    const p = calculerProgres({
      versions: [],
      realisations: [],
      aujourdhui: AUJOURDHUI,
      semaines: 6,
    });
    expect(p).toMatchObject({ faites: 0, prevues: 0, taux: null, ressentiMoyen: null, scores: [] });
    expect(p.semaines).toHaveLength(6);
    expect(
      p.semaines.every((s) => s.faites === 0 && s.prevues === 0 && !s.creuse && s.taux === null),
    ).toBe(true);
  });

  it("programme envoyé mais rien de fait : toutes les semaines sont creuses", () => {
    const p = calculerProgres({ versions, realisations: [], aujourdhui: AUJOURDHUI, semaines: 4 });
    expect(p.taux).toBe(0);
    expect(p.semaines.map((s) => s.creuse)).toEqual([true, true, true, true]);
  });
});

describe("alerte d'inactivité", () => {
  const base = { aujourdhui: AUJOURDHUI, seuil: 10, programmeDepuis: "2026-10-01" };

  it("se déclenche à partir du nombre de jours réglé", () => {
    expect(alerteInactivite({ ...base, derniereFaite: "2026-11-14" })).toEqual({
      alerte: true,
      jours: 11,
    });
    expect(alerteInactivite({ ...base, derniereFaite: "2026-11-15" })).toEqual({
      alerte: true,
      jours: 10,
    });
    expect(alerteInactivite({ ...base, derniereFaite: "2026-11-16" })).toEqual({
      alerte: false,
      jours: 9,
    });
    expect(alerteInactivite({ ...base, seuil: 5, derniereFaite: "2026-11-16" }).alerte).toBe(true);
  });

  it("jamais rien fait : compté depuis l'envoi du programme", () => {
    expect(
      alerteInactivite({ ...base, derniereFaite: null, programmeDepuis: "2026-11-13" }),
    ).toEqual({
      alerte: true,
      jours: 12,
    });
    expect(
      alerteInactivite({ ...base, derniereFaite: null, programmeDepuis: "2026-11-20" }).alerte,
    ).toBe(false);
  });

  it("sans programme envoyé : pas d'alerte (rien n'était attendu)", () => {
    expect(alerteInactivite({ ...base, derniereFaite: null, programmeDepuis: null })).toEqual({
      alerte: false,
      jours: null,
    });
  });
});

describe("formats", () => {
  it("période : 4, 6 ou 12 semaines (6 par défaut)", () => {
    expect(periodeProgresSchema.parse(undefined)).toBe(6);
    expect(periodeProgresSchema.parse("12")).toBe(12);
    expect(periodeProgresSchema.safeParse("5").success).toBe(false);
  });
});
