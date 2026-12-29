import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { t } from "@app/shared";
import { ListePatients, type PatientCarte } from "./ListePatients";

const langage = { id: "c1", nom: "Langage écrit", slug: "langage-ecrit" };
const voix = { id: "c2", nom: "Voix", slug: "voix" };
const carte = (id: string, prenom: string, nom: string, pathos = [langage]): PatientCarte => ({
  id,
  prenom,
  nom,
  ageEtNaissance: "7 ans · 01/01/2019",
  pathologies: pathos,
  alerteJours: null,
});
const patients = [
  carte("p1", "Léa", "Exemple"),
  carte("p2", "Tom", "Martin"),
  carte("p3", "Paul", "Exemple", [voix]),
];

afterEach(cleanup);

const afficher = (initial = { q: "", pathologie: "" }) =>
  render(<ListePatients patients={patients} categories={[langage, voix]} initial={initial} />);
const noms = () =>
  within(screen.getByRole("list"))
    .getAllByRole("link")
    .map((a) => a.querySelector(".patient-nom")?.textContent);

describe("<ListePatients> : recherche pendant la frappe", () => {
  it("dès la première lettre, la liste se filtre (prénom ou nom, sans accents)", () => {
    afficher();
    expect(noms()).toHaveLength(3);
    const champ = screen.getByRole("searchbox", { name: t("web.patients.recherche") });
    fireEvent.change(champ, { target: { value: "l" } });
    expect(noms()).toEqual(["Léa Exemple"]);
    fireEvent.change(champ, { target: { value: "exe" } });
    expect(noms()).toEqual(["Léa Exemple", "Paul Exemple"]);
    fireEvent.change(champ, { target: { value: "lea ex" } });
    expect(noms()).toEqual(["Léa Exemple"]);
    expect(screen.getByRole("status").textContent).toBe(t("web.patients.resultat"));
  });

  it("aucun résultat : message ; « Effacer » remet toute la liste", () => {
    afficher();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zoé" } });
    expect(screen.getByText(t("web.patients.aucunResultat"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t("web.patients.effacer") }));
    expect(noms()).toHaveLength(3);
  });

  it("filtre par pathologie, combiné avec le nom ; l'adresse peut pré-remplir", () => {
    afficher({ q: "exemple", pathologie: "" });
    expect(noms()).toEqual(["Léa Exemple", "Paul Exemple"]);
    fireEvent.change(screen.getByRole("combobox", { name: t("web.patients.filtrePathologie") }), {
      target: { value: "voix" },
    });
    expect(noms()).toEqual(["Paul Exemple"]);
  });
});
