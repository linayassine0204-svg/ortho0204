import { describe, expect, it } from "vitest";
import { historiqueExercices, totalFois } from "./historique-exercices.ts";

const real = (
  jour: string,
  partiel: Partial<Parameters<typeof historiqueExercices>[1][number]> = {},
) => ({
  exerciceId: "rimes",
  jour,
  fait: true,
  ressenti: null,
  score: null,
  scoreMax: null,
  ...partiel,
});

describe("historiqueExercices", () => {
  it("compte les séances au cabinet ; niveau actuel et depuis quand", () => {
    const h = historiqueExercices(
      [
        { jour: "2026-12-22", exercices: [{ exerciceId: "rimes", niveau: 2 }] },
        { jour: "2026-11-10", exercices: [{ exerciceId: "rimes", niveau: 1 }] },
        { jour: "2026-12-01", exercices: [{ exerciceId: "rimes", niveau: 2 }] },
        { jour: "2026-12-08", exercices: [{ exerciceId: "syllabes", niveau: 1 }] },
      ],
      [],
    );
    expect(h.rimes).toMatchObject({
      seances: 3,
      derniereSeance: "2026-12-22",
      niveau: 2,
      niveauDepuis: "2026-12-01",
      maison: 0,
    });
    expect(h.syllabes?.seances).toBe(1);
  });

  it("maison : seules les fois « fait » comptent ; score moyen, dernier score, ressentis", () => {
    const h = historiqueExercices(
      [],
      [
        real("2026-12-23", { score: 9, scoreMax: 10, ressenti: "FACILE" }),
        real("2026-12-24", { fait: false, score: 0, scoreMax: 10 }),
        real("2026-12-25", { score: 4, scoreMax: 5, ressenti: "DIFFICILE" }),
        real("2026-12-26", { ressenti: "FACILE" }),
      ],
    ).rimes;
    expect(h?.maison).toBe(3);
    expect(h?.derniereMaison).toBe("2026-12-26");
    expect(h?.scoreMoyen).toBeCloseTo(0.85);
    expect(h?.dernierScore).toEqual({ score: 4, sur: 5 });
    expect(h?.ressentis).toEqual({ FACILE: 2, MOYEN: 0, DIFFICILE: 1 });
  });

  it("total des fois (séance + maison) ; 0 pour un exercice jamais fait", () => {
    const h = historiqueExercices(
      [{ jour: "2026-12-22", exercices: [{ exerciceId: "rimes", niveau: 1 }] }],
      [real("2026-12-23"), real("2026-12-24")],
    );
    expect(totalFois(h.rimes)).toBe(3);
    expect(totalFois(h.inconnu)).toBe(0);
  });
});
