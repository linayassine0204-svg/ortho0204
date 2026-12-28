import { describe, expect, it } from "vitest";
import { suggererProgramme } from "./suggestions-programme.ts";

const ex = (id: string, slug: string, ageMin = 4, ageMax = 10) => ({
  id,
  categorie: { slug },
  ageMin,
  ageMax,
});
const exercices = [
  ex("a1", "articulation"),
  ex("a2", "articulation"),
  ex("a3", "articulation", 12, 18), // hors âge
  ex("l1", "langage-ecrit"),
  ex("l2", "langage-ecrit"),
  ex("v1", "voix"), // hors pathologie
];
const patient = { age: 7, pathologies: ["articulation", "langage-ecrit"] };

describe("suggererProgramme", () => {
  it("d'abord la dernière séance au même niveau, puis du nouveau au niveau 1 en alternant", () => {
    expect(
      suggererProgramme({
        patient,
        exercices,
        vusEnSeance: [
          { exerciceId: "v1", niveau: 2 }, // travaillé au cabinet : proposé même hors pathologie
          { exerciceId: "a2", niveau: 3 },
        ],
        dansLeProgramme: [],
      }),
    ).toEqual([
      { exerciceId: "v1", niveau: 2, raison: "VU_EN_SEANCE" },
      { exerciceId: "a2", niveau: 3, raison: "VU_EN_SEANCE" },
      { exerciceId: "a1", niveau: 1, raison: "NOUVEAU" },
      { exerciceId: "l1", niveau: 1, raison: "NOUVEAU" },
      { exerciceId: "l2", niveau: 1, raison: "NOUVEAU" },
    ]);
  });

  it("jamais un exercice déjà dans le programme, ni un exercice non visible, ni hors âge", () => {
    const s = suggererProgramme({
      patient,
      exercices,
      vusEnSeance: [
        { exerciceId: "a1", niveau: 2 },
        { exerciceId: "inconnu", niveau: 1 },
      ],
      dansLeProgramme: ["a1", "l1"],
    });
    expect(s.map((x) => x.exerciceId)).toEqual(["a2", "l2"]);
  });

  it("respecte le nombre maximum", () => {
    expect(
      suggererProgramme({ patient, exercices, vusEnSeance: [], dansLeProgramme: [], nombre: 2 }),
    ).toHaveLength(2);
  });

  it("sans pathologie ni séance : aucune suggestion", () => {
    expect(
      suggererProgramme({
        patient: { age: 7, pathologies: [] },
        exercices,
        vusEnSeance: [],
        dansLeProgramme: [],
      }),
    ).toEqual([]);
  });
});
