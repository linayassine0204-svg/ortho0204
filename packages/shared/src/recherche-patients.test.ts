import { describe, expect, it } from "vitest";
import { patientCorrespond } from "./recherche-patients.ts";

describe("recherche d'un patient pendant la frappe", () => {
  const lea = { prenom: "Léa", nom: "Exemple" };
  it("début du prénom ou du nom, sans accents ni majuscules", () => {
    expect(patientCorrespond(lea, "")).toBe(true);
    expect(patientCorrespond(lea, "l")).toBe(true);
    expect(patientCorrespond(lea, "LEA")).toBe(true);
    expect(patientCorrespond(lea, "exe")).toBe(true);
    expect(patientCorrespond(lea, "léa ex")).toBe(true);
    expect(patientCorrespond(lea, "ea")).toBe(false);
    expect(patientCorrespond(lea, "tom")).toBe(false);
    expect(patientCorrespond({ prenom: "Paul" }, "pa")).toBe(true);
  });
});
