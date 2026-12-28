import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { t, type ExerciceBibliotheque } from "@app/shared";
import type { ElementSeanceVue, Preparation } from "@/lib/serveur/seances";
import { EcranPreparation } from "./EcranPreparation";

// Écran Préparation : « Depuis la dernière séance » (ce qui a été travaillé à la maison),
// plan de la séance (ordonné), suggestions, bibliothèque dans un panneau (même composant),
// « À préparer » et notes. Données fictives, API simulée.

const P = "web.preparation";
const categorie = { id: "c1", nom: "Langage écrit", slug: "langage-ecrit" };
function exercice(id: string, titre: string, materiel: string[]): ExerciceBibliotheque {
  return {
    id,
    titre,
    description: "Description fictive.",
    apercuConsigne: "Consigne courte.",
    apercuImage: null,
    materiel,
    dureeMinutes: 10,
    scoreMax: null,
    ageMin: 4,
    ageMax: 9,
    categorie,
    niveaux: [1, 2, 3].map((niveau) => ({
      niveau: niveau as 1 | 2 | 3,
      consigne: `${titre} — ${niveau}`,
    })),
    perso: false,
    aValider: true,
    favori: false,
  };
}
const exercices = [
  exercice("e1", "Rimes", ["Cartes images"]),
  exercice("e2", "Syllabes", ["Miroir"]),
  exercice("e3", "Lecture flash", ["miroir", "Liste de mots"]),
];
const ex = (id: string) => exercices.find((e) => e.id === id) as ExerciceBibliotheque;
const patient = { id: "p1", prenom: "Léa", age: 7, pathologies: ["langage-ecrit"] };

function vue(e: ExerciceBibliotheque, niveau: 1 | 2 | 3, autres: Partial<ElementSeanceVue> = {}) {
  return {
    id: `s-${e.id}`,
    exerciceId: e.id,
    titre: e.titre,
    apercuConsigne: e.apercuConsigne,
    categorie: { nom: categorie.nom, slug: categorie.slug },
    niveau,
    consigne: `${e.titre} — ${niveau}`,
    dureeMinutes: e.dureeMinutes,
    materiel: e.materiel,
    aValider: true,
    origine: "BIBLIOTHEQUE",
    raison: null,
    retenu: true,
    ...autres,
  } satisfies ElementSeanceVue;
}

const preparation = (elements: ElementSeanceVue[]): Preparation => ({
  seance: {
    id: "seance1",
    date: new Date("2026-11-27T09:00:00Z"),
    objectifs: null,
    materiel: null,
    notes: null,
    pointsAReprendre: null,
    elements,
  },
  resume: {
    maison: {
      depuis: "2026-11-20",
      jusqua: "2026-11-26",
      prevues: 5,
      faites: 4,
      taux: 0.8,
      ressentis: { FACILE: 3, MOYEN: 1, DIFFICILE: 0 },
      lignes: [
        {
          elementId: "pe1",
          titre: "Rimes",
          niveau: 1,
          prevues: 3,
          faites: 2,
          taux: 2 / 3,
          ressentis: { FACILE: 1, MOYEN: 1, DIFFICILE: 0 },
          scoreMoyen: 0.85,
          dernierScore: { score: 9, scoreMax: 10 },
        },
      ],
    },
    derniereSeance: {
      date: new Date("2026-11-20T09:00:00Z"),
      notes: "Notes fictives de la séance précédente.",
      pointsAReprendre: "Reprendre les rimes (fictif).",
      exercices: [{ titre: "Syllabes", niveau: 2 }],
    },
  },
});

const suggestion = vue(ex("e1"), 2, {
  origine: "PROPOSITION",
  raison: "NIVEAU_SUIVANT",
  retenu: false,
});

let appels: { url: string; methode: string; corps: unknown }[];
beforeEach(() => {
  appels = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const corps = init.body ? JSON.parse(String(init.body)) : undefined;
      appels.push({ url, methode: init.method ?? "GET", corps });
      const json = (donnees: unknown, status = 200) =>
        new Response(JSON.stringify(donnees), {
          status,
          headers: { "content-type": "application/json" },
        });
      if (url.endsWith("/seances/seance1/elements")) {
        return json({ element: vue(ex(corps.exerciceId), corps.niveau) }, 201);
      }
      if (url.endsWith("/elements/s-e1") && init.method === "PATCH") {
        return json({ element: { ...suggestion, retenu: true, niveau: corps.niveau ?? 2 } });
      }
      if (url.endsWith("/ordre")) return json({ elements: [] });
      return new Response(null, { status: 204 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function afficher(elements: ElementSeanceVue[]) {
  render(
    <EcranPreparation
      patient={patient}
      initial={preparation(elements)}
      exercices={exercices}
      categories={[categorie]}
    />,
  );
}

const plan = () => screen.queryByRole("list", { name: t(`${P}.plan.titre`) });
const tiroir = () => screen.getByRole("dialog", { hidden: true });

describe("<EcranPreparation> : depuis la dernière séance", () => {
  it("dit clairement ce qui a été travaillé à la maison, exercice par exercice", () => {
    afficher([suggestion]);
    expect(screen.getByText("4 exercices faits sur 5 prévus (80 %)")).toBeTruthy();
    const ligne = screen.getByRole("row", { name: /Rimes/ });
    expect(within(ligne).getByText("· niv. 1")).toBeTruthy();
    expect(within(ligne).getByText("2 fois sur 3 prévues")).toBeTruthy();
    expect(within(ligne).getByText("1 facile, 1 moyen")).toBeTruthy();
    expect(within(ligne).getByText("85 %")).toBeTruthy();
  });

  it("dernière séance : exercices faits au cabinet, points à reprendre ; notes repliées", () => {
    afficher([suggestion]);
    expect(screen.getByText(/Syllabes \(niv\. 2\)/)).toBeTruthy();
    expect(screen.getByText("Reprendre les rimes (fictif).")).toBeTruthy();
    const notes = screen.getByText("Notes fictives de la séance précédente.").closest("details");
    expect(notes?.open).toBe(false);
    expect(
      screen.getByRole("link", { name: t(`${P}.resume.voirSeances`) }).getAttribute("href"),
    ).toBe("/patients/p1/fiche#seances");
  });
});

describe("<EcranPreparation> : plan de la séance", () => {
  it("plan vide : un message ; la suggestion s'ajoute au plan en un clic", async () => {
    afficher([suggestion]);
    expect(plan()).toBeNull();
    expect(screen.getByText(t(`${P}.plan.vide`))).toBeTruthy();
    const suggestions = screen.getByRole("list", { name: t(`${P}.plan.suggestions`) });
    expect(within(suggestions).getByText(/Niveau suivant : derniers résultats bons/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: `${t(`${P}.plan.ajouter`)} : Rimes` }));
    await waitFor(() =>
      expect(within(plan() as HTMLElement).getByRole("listitem", { name: "Rimes" })).toBeTruthy(),
    );
    expect(appels[0]).toMatchObject({ methode: "PATCH", corps: { retenu: true } });
    expect(screen.getByText(/1 exercice · 10 min/)).toBeTruthy();
  });

  it("écarter une suggestion la retire", async () => {
    afficher([suggestion]);
    fireEvent.click(screen.getByRole("button", { name: `${t(`${P}.plan.ecarter`)} : Rimes` }));
    await waitFor(() => expect(screen.getByText(t(`${P}.plan.aucuneSuggestion`))).toBeTruthy());
    expect(appels[0]?.methode).toBe("DELETE");
  });

  it("réordonner le plan (↑ ↓) : l'ordre est envoyé au serveur", async () => {
    afficher([vue(ex("e2"), 1), vue(ex("e3"), 1)]);
    fireEvent.click(screen.getByRole("button", { name: `${t(`${P}.plan.descendre`)} : Syllabes` }));
    await waitFor(() =>
      expect(appels[0]).toMatchObject({
        url: "/api/patients/p1/seances/seance1/ordre",
        methode: "PUT",
        corps: { elementIds: ["s-e3", "s-e2"] },
      }),
    );
    const titres = within(plan() as HTMLElement)
      .getAllByRole("listitem")
      .map((li) => li.getAttribute("aria-label"));
    expect(titres).toEqual(["Lecture flash", "Syllabes"]);
  });

  it("la bibliothèque s'ouvre dans un panneau (même composant) ; un seul bouton d'ajout", async () => {
    afficher([]);
    expect(tiroir().hasAttribute("open")).toBe(false);
    fireEvent.click(
      screen.getByRole("button", { name: `+ ${t(`${P}.plan.ajouterBibliotheque`)}` }),
    );
    expect(tiroir().hasAttribute("open")).toBe(true);
    const panneau = within(tiroir());
    expect(panneau.getByRole("search")).toBeTruthy();
    expect(panneau.getByText(/Léa/)).toBeTruthy();
    fireEvent.click(panneau.getByRole("button", { name: /Lecture flash/ }));
    fireEvent.click(panneau.getByLabelText(t("web.bibliotheque.niveauCourt", { niveau: 3 })));
    const boutons = panneau
      .getAllByRole("button")
      .filter((b) => /^Ajouter/.test(b.textContent ?? ""));
    expect(boutons).toHaveLength(1);
    fireEvent.click(boutons[0] as HTMLElement);
    await waitFor(() =>
      expect(
        within(plan() as HTMLElement).getByRole("listitem", { name: "Lecture flash" }),
      ).toBeTruthy(),
    );
    expect(appels[0]?.corps).toEqual({ exerciceId: "e3", niveau: 3 });
    expect(
      screen.queryByRole("button", { name: new RegExp(t("web.programme.ajouter")) }),
    ).toBeNull();
  });
});

describe("<EcranPreparation> : à préparer et notes", () => {
  it("matériel du plan à cocher (sans doublon), fiche PDF, pas de programme à la maison", () => {
    afficher([vue(ex("e2"), 1), vue(ex("e3"), 1)]);
    const materiel = screen.getByRole("list", { name: t(`${P}.materiel.titre`) });
    expect(within(materiel).getAllByRole("checkbox")).toHaveLength(2);
    expect(within(materiel).getByText("Liste de mots")).toBeTruthy();
    expect(screen.getByRole("link", { name: t(`${P}.pdf.exporter`) }).getAttribute("href")).toBe(
      "/api/patients/p1/seances/seance1/pdf",
    );
    expect(screen.queryByRole("heading", { name: t("web.programme.titre") })).toBeNull();
  });

  it("notes repliables, enregistrées ; dictée annoncée indisponible sans reconnaissance locale", async () => {
    afficher([]);
    fireEvent.click(screen.getByText(t(`${P}.notes.replier`)));
    fireEvent.change(screen.getByLabelText(t(`${P}.notes.notes`)), {
      target: { value: "Notes fictives." },
    });
    fireEvent.click(screen.getByRole("button", { name: t(`${P}.notes.enregistrer`) }));
    await screen.findByText(t(`${P}.notes.enregistrees`));
    expect(appels.at(-1)).toMatchObject({
      url: "/api/patients/p1/seances/seance1",
      methode: "PATCH",
      corps: { notes: "Notes fictives." },
    });
    expect((await screen.findAllByText(t(`${P}.notes.dicteeIndisponible`))).length).toBeGreaterThan(
      0,
    );
  });
});
