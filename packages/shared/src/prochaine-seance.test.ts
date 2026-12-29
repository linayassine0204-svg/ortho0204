import { describe, expect, it } from "vitest";
import {
  ajouterMois,
  choixProchaineSeance,
  delaiAvant,
  prochaineSeanceAcceptee,
  prochaineSeanceSchema,
} from "./prochaine-seance.ts";

describe("prochaine séance", () => {
  it("format : AAAA-MM-JJ, date réelle, ou null pour effacer", () => {
    expect(prochaineSeanceSchema.safeParse({ date: "2026-12-23" }).success).toBe(true);
    expect(prochaineSeanceSchema.safeParse({ date: null }).success).toBe(true);
    expect(prochaineSeanceSchema.safeParse({ date: "2026-02-30" }).success).toBe(false);
    expect(prochaineSeanceSchema.safeParse({ date: "23/12/2026" }).success).toBe(false);
    expect(prochaineSeanceSchema.safeParse({}).success).toBe(false);
  });

  it("acceptée à partir de demain, au plus un an à l'avance", () => {
    expect(prochaineSeanceAcceptee("2026-12-02", "2026-12-01")).toBe(true);
    expect(prochaineSeanceAcceptee("2026-12-01", "2026-12-01")).toBe(false);
    expect(prochaineSeanceAcceptee("2026-11-30", "2026-12-01")).toBe(false);
    expect(prochaineSeanceAcceptee("2027-12-02", "2026-12-01")).toBe(true);
    expect(prochaineSeanceAcceptee("2027-12-03", "2026-12-01")).toBe(false);
  });

  it("choix rapides : 1 semaine, 2 semaines, 1 mois (fin de mois gérée)", () => {
    expect(choixProchaineSeance("2026-12-01").map((c) => c.date)).toEqual([
      "2026-12-08",
      "2026-12-15",
      "2027-01-01",
    ]);
    expect(ajouterMois("2027-01-31", 1)).toBe("2027-02-28");
    expect(ajouterMois("2026-12-15", 1)).toBe("2027-01-15");
  });

  it("délai lisible : demain, en jours, puis en semaines", () => {
    expect(delaiAvant("2026-12-02", "2026-12-01")).toEqual({ unite: "demain", n: 1 });
    expect(delaiAvant("2026-12-08", "2026-12-01")).toEqual({ unite: "jours", n: 7 });
    expect(delaiAvant("2026-12-22", "2026-12-01")).toEqual({ unite: "semaines", n: 3 });
  });
});
