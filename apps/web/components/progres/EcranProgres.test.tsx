import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { calculerProgres, t, type RealisationPourProgres } from "@app/shared";
import { EcranProgres } from "./EcranProgres";

// Écran Progrès : chiffres clés, barres (semaines creuses en ambre, hachurées ET nommées),
// tableau des chiffres exacts, scores, patient sans programme. Données fictives.

const P = "web.progres";
const AUJOURDHUI = "2026-11-25";
const r = (jour: string, autres: Partial<RealisationPourProgres> = {}): RealisationPourProgres => ({
  elementId: "a",
  exerciceId: "ex",
  titre: "Rimes",
  jour,
  fait: true,
  ressenti: "MOYEN",
  score: 8,
  scoreMax: 10,
  niveau: 1,
  ...autres,
});
const progres = calculerProgres({
  versions: [
    {
      depuis: "2026-10-01",
      elements: [{ elementId: "a", foisParSemaine: 2, jours: ["LUNDI", "JEUDI"] }],
    },
  ],
  realisations: [r("2026-11-02"), r("2026-11-05"), r("2026-11-16")],
  aujourdhui: AUJOURDHUI,
  semaines: 4,
});

afterEach(cleanup);

describe("<EcranProgres>", () => {
  it("chiffres clés, période choisie, une barre par semaine avec son libellé", () => {
    render(
      <EcranProgres
        patientId="p1"
        semaines={4}
        donnees={{ progres, programmeEnvoye: true, alerte: { alerte: false, jours: 2 } }}
      />,
    );
    expect(screen.getByText(t(`${P}.taux`))).toBeTruthy();
    expect(
      screen.getByText(t(`${P}.tauxDetail`, { faites: 3, prevues: progres.prevues })),
    ).toBeTruthy();
    expect(screen.getByText(t(`${P}.ressentiValeur`, { valeur: "2,0" }))).toBeTruthy();
    const actif = screen.getByRole("link", { name: t(`${P}.semaines`, { n: 4 }) });
    expect(actif.getAttribute("aria-current")).toBe("page");
    expect(
      screen.getByRole("link", { name: t(`${P}.semaines`, { n: 12 }) }).getAttribute("href"),
    ).toBe("/patients/p1/progres?semaines=12");
    expect(screen.getByLabelText("Semaine du 02/11/2026 : 2 faits sur 2 prévus")).toBeTruthy();
  });

  it("semaine creuse : ambre hachuré, nommée sous la barre et dans le tableau", () => {
    const { container } = render(
      <EcranProgres
        patientId="p1"
        semaines={4}
        donnees={{ progres, programmeEnvoye: true, alerte: { alerte: false, jours: 2 } }}
      />,
    );
    // Semaine du 9 : rien (creuse) ; du 16 : 1 sur 2 = la moitié (pas creuse) ;
    // semaine en cours : lundi prévu, rien de fait (creuse).
    expect(progres.semaines.map((s) => s.creuse)).toEqual([false, true, false, true]);
    expect(container.querySelectorAll(".barre-creuse")).toHaveLength(0); // semaine vide : pas de barre
    expect(screen.getAllByText(t(`${P}.creuse`)).length).toBeGreaterThan(0);
    const tableau = screen.getByRole("table", { name: t(`${P}.tableau`) });
    expect(within(tableau).getByText(`09/11/2026 (${t(`${P}.creuse`)})`)).toBeTruthy();
  });

  it("scores par exercice et par niveau, avec la courbe semaine par semaine", () => {
    render(
      <EcranProgres
        patientId="p1"
        semaines={4}
        donnees={{ progres, programmeEnvoye: true, alerte: { alerte: false, jours: 2 } }}
      />,
    );
    expect(screen.getByRole("rowheader", { name: "Rimes" })).toBeTruthy();
    expect(screen.getByRole("img", { name: /^Semaines : 02\/11 80 %/ })).toBeTruthy();
  });

  it("patient sans programme envoyé : un message, aucun chiffre", () => {
    const vide = calculerProgres({
      versions: [],
      realisations: [],
      aujourdhui: AUJOURDHUI,
      semaines: 6,
    });
    render(
      <EcranProgres
        patientId="p1"
        semaines={6}
        donnees={{ progres: vide, programmeEnvoye: false, alerte: { alerte: false, jours: null } }}
      />,
    );
    expect(screen.getByText(t(`${P}.aucuneDonnee`))).toBeTruthy();
    expect(screen.queryByText(t(`${P}.taux`))).toBeNull();
  });
});
