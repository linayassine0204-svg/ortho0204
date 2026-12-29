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
  prochainRendezVous: null,
  creneauHabituel: { heure: "11:00", dureeMinutes: 45 },
  aujourdhui: "2026-12-01",
  historique: {
    e1: {
      seances: 4,
      derniereSeance: "2026-11-20",
      niveau: 1,
      niveauDepuis: "2026-11-06",
      maison: 7,
      derniereMaison: "2026-11-26",
      scoreMoyen: 0.93,
      dernierScore: { score: 9, sur: 10 },
      ressentis: { FACILE: 5, MOYEN: 0, DIFFICILE: 2 },
    },
  },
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
      if (url.endsWith("/proposition")) return json({ elements: [suggestion], aucuneAutre: true });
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
const tiroir = () => document.querySelector("dialog.tiroir-bibliotheque") as HTMLDialogElement;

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
    const cabinet = screen.getByRole("list", { name: t(`${P}.resume.enSeance`) });
    expect(
      within(cabinet)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["Syllabes · niv. 2"]);
    expect(screen.getByText("Reprendre les rimes (fictif).")).toBeTruthy();
    const notes = screen.getByText("Notes fictives de la séance précédente.").closest("details");
    expect(notes?.open).toBe(false);
    expect(
      screen.getByRole("link", { name: t(`${P}.resume.voirSeances`) }).getAttribute("href"),
    ).toBe("/patients/p1/fiche#seances");
  });
});

describe("<EcranPreparation> : historique de chaque exercice", () => {
  it("« déjà fait N× » ; la bulle donne séance, maison, niveau, score, ressentis", () => {
    afficher([suggestion, vue(ex("e2"), 1)]);
    const suggestions = screen.getByRole("list", { name: t(`${P}.plan.suggestions`) });
    const bouton = within(suggestions).getByRole("button", { name: "déjà fait 11×" });
    const bulle = document.getElementById(bouton.getAttribute("aria-describedby") ?? "");
    expect(bulle?.hidden).toBe(true);
    fireEvent.focus(bouton);
    expect(bulle?.hidden).toBe(false);
    expect(bulle?.textContent).toContain("Rimes · historique de Léa");
    expect(bulle?.textContent).toContain("4 fois · dernière le 20/11");
    expect(bulle?.textContent).toContain("7 fois · dernière le 26/11");
    expect(bulle?.textContent).toContain("1 depuis le 06/11");
    expect(bulle?.textContent).toContain("93 % (dernier 9/10)");
    expect(bulle?.textContent).toContain("5 facile · 2 difficile");
    fireEvent.keyDown(bouton, { key: "Escape" });
    expect(bulle?.hidden).toBe(true);
    // Exercice jamais fait par le patient.
    const ligne = within(plan() as HTMLElement).getByRole("listitem", { name: "Syllabes" });
    expect(within(ligne).getByText("Jamais fait")).toBeTruthy();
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
    const section = screen.getByRole("region", { name: t(`${P}.plan.titre`) });
    expect(within(section).getByText(/1 exercice · 10 min/)).toBeTruthy();
  });

  it("écarter une suggestion la retire", async () => {
    afficher([suggestion]);
    fireEvent.click(screen.getByRole("button", { name: `${t(`${P}.plan.ecarter`)} : Rimes` }));
    await waitFor(() => expect(screen.getByText(t(`${P}.plan.aucuneSuggestion`))).toBeTruthy());
    expect(appels[0]?.methode).toBe("DELETE");
  });

  it("réordonner le plan (↑ ↓) : l'ordre est envoyé au serveur", async () => {
    afficher([vue(ex("e2"), 1), vue(ex("e3"), 1)]);
    fireEvent.click(
      screen.getByRole("button", { name: `${t("web.exercices.descendre")} : Syllabes` }),
    );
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
      screen.getByRole("button", { name: `+ ${t("web.exercices.ajouterBibliotheque")}` }),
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

describe("<EcranPreparation> : détail d'un exercice", () => {
  const fenetre = () => document.querySelector("dialog.fenetre-exercice") as HTMLDialogElement;

  it("cliquer sur une suggestion ouvre son détail : à quoi elle sert, maquette, 3 niveaux", () => {
    afficher([suggestion]);
    expect(fenetre().hasAttribute("open")).toBe(false);
    fireEvent.click(
      screen.getByRole("button", { name: `${t("web.exercices.detailVoir")} : Rimes` }),
    );
    expect(fenetre().hasAttribute("open")).toBe(true);
    const f = within(fenetre());
    expect(f.getByText("Description fictive.")).toBeTruthy();
    expect(f.getByText(/Niveau suivant : derniers résultats bons/)).toBeTruthy();
    expect(f.getByRole("img", { name: /Aperçu fictif.*Rimes, niveau 2/ })).toBeTruthy();
    const niveaux = f.getByRole("list", { name: t("web.bibliotheque.tousNiveauxListe") });
    expect(
      within(niveaux)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["Niv. 1 Rimes — 1", "Niv. 2 Rimes — 2", "Niv. 3 Rimes — 3"]);
  });

  it("depuis le détail : choisir le niveau 3 et ajouter au plan", async () => {
    afficher([suggestion]);
    fireEvent.click(
      screen.getByRole("button", { name: `${t("web.exercices.detailVoir")} : Rimes` }),
    );
    const f = within(fenetre());
    fireEvent.click(f.getByLabelText(t("web.bibliotheque.niveauCourt", { niveau: 3 })));
    expect(f.getByRole("img", { name: /niveau 3/ })).toBeTruthy();
    fireEvent.click(
      f.getByRole("button", { name: t(`${P}.detail.ajouter`, { niveau: "Niv. 3" }) }),
    );
    await waitFor(() =>
      expect(appels[0]).toMatchObject({ methode: "PATCH", corps: { retenu: true, niveau: 3 } }),
    );
    await waitFor(() => expect(fenetre().hasAttribute("open")).toBe(false));
  });

  it("« Proposer d'autres suggestions » sans autre exercice possible : on le dit", async () => {
    afficher([suggestion]);
    fireEvent.click(screen.getByRole("button", { name: t(`${P}.plan.autres`) }));
    expect(await screen.findByText(t(`${P}.plan.aucuneAutre`, { prenom: "Léa" }))).toBeTruthy();
    expect(screen.getByRole("list", { name: t(`${P}.plan.suggestions`) })).toBeTruthy();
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

  it("matériel en plus : ajouté à la liste (Entrée), enregistré, retirable", async () => {
    afficher([vue(ex("e2"), 1)]);
    const champ = screen.getByLabelText(t(`${P}.aPreparer.enPlus`));
    fireEvent.change(champ, { target: { value: "Feuille" } });
    fireEvent.submit(champ.closest("form") as HTMLFormElement);
    const materiel = screen.getByRole("list", { name: t(`${P}.materiel.titre`) });
    await waitFor(() => expect(within(materiel).getByText("Feuille")).toBeTruthy());
    expect(appels.at(-1)).toMatchObject({
      url: "/api/patients/p1/seances/seance1",
      methode: "PATCH",
      corps: { materiel: "Feuille" },
    });
    expect((champ as HTMLInputElement).value).toBe("");
    fireEvent.click(
      screen.getByRole("button", { name: `${t(`${P}.aPreparer.retirer`)} : Feuille` }),
    );
    await waitFor(() => expect(within(materiel).queryByText("Feuille")).toBeNull());
    expect(appels.at(-1)?.corps).toEqual({ materiel: "" });
  });

  it("barre du bas : « Terminer la séance » et la fiche PDF, avec la durée du plan", () => {
    afficher([vue(ex("e2"), 1)]);
    const barre = screen.getByRole("region", { name: t(`${P}.barre.titre`) });
    expect(within(barre).getByText(/1 exercice · 10 min/)).toBeTruthy();
    expect(within(barre).getByRole("button", { name: `✓ ${t(`${P}.terminer`)}` })).toBeTruthy();
    expect(within(barre).getByRole("link", { name: t(`${P}.pdf.exporter`) })).toBeTruthy();
    expect(screen.getByRole("complementary").textContent).not.toContain(t(`${P}.terminer`));
  });

  it("« Terminer la séance » : on prend le prochain rendez-vous (heure habituelle), puis fin", async () => {
    afficher([vue(ex("e2"), 1)]);
    const fenetre = () => document.querySelector("dialog.fenetre-fin-seance") as HTMLDialogElement;
    expect(fenetre().hasAttribute("open")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: `✓ ${t(`${P}.terminer`)}` }));
    expect(fenetre().hasAttribute("open")).toBe(true);
    const f = within(fenetre());
    // Choix rapide : dans 2 semaines (aujourd'hui = mardi 1er décembre 2026).
    // Pas de jour choisi : on ne peut pas encore terminer (ou « Pas encore fixée »).
    const confirmer = () =>
      f.getByRole("button", { name: t("web.prochaineSeance.fin.confirmer") }) as HTMLButtonElement;
    expect(confirmer().disabled).toBe(true);
    expect((f.getByLabelText(t("web.rendezVous.heure")) as HTMLInputElement).value).toBe("11:00");
    fireEvent.click(f.getByRole("button", { name: /Dans 2 semaines/ }));
    expect(f.getByRole("button", { name: /Dans 2 semaines/ }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.click(f.getByRole("button", { name: t("web.prochaineSeance.fin.confirmer") }));
    await waitFor(() =>
      expect(appels.find((a) => a.url.endsWith("/terminer"))).toMatchObject({
        url: "/api/patients/p1/seances/seance1/terminer",
        methode: "POST",
        corps: { rendezVous: { date: "2026-12-15", heure: "11:00", dureeMinutes: 45 } },
      }),
    );
    await waitFor(() => expect(fenetre().hasAttribute("open")).toBe(false));
  });

  it("« Terminer la séance » : rendez-vous déjà pris → rappelé, rien d'autre à choisir", async () => {
    render(
      <EcranPreparation
        patient={patient}
        initial={{
          ...preparation([vue(ex("e2"), 1)]),
          prochainRendezVous: {
            id: "rv1",
            patientId: "p1",
            date: "2026-12-08",
            heure: "17:30",
            dureeMinutes: 30,
          },
        }}
        exercices={exercices}
        categories={[categorie]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: `✓ ${t(`${P}.terminer`)}` }));
    const f = within(document.querySelector("dialog.fenetre-fin-seance") as HTMLElement);
    expect(f.getByText("mardi 8 décembre à 17 h 30")).toBeTruthy();
    expect(f.queryByRole("button", { name: /Dans 2 semaines/ })).toBeNull();
    fireEvent.click(f.getByRole("button", { name: t("web.prochaineSeance.fin.confirmer") }));
    await waitFor(() => expect(appels.find((a) => a.url.endsWith("/terminer"))?.corps).toEqual({}));
  });

  it("« Terminer la séance » : « Pas encore fixée » → fin sans rendez-vous", async () => {
    afficher([vue(ex("e2"), 1)]);
    fireEvent.click(screen.getByRole("button", { name: `✓ ${t(`${P}.terminer`)}` }));
    const f = within(document.querySelector("dialog.fenetre-fin-seance") as HTMLElement);
    fireEvent.click(f.getByLabelText(t("web.prochaineSeance.sansDate")));
    fireEvent.click(f.getByRole("button", { name: t("web.prochaineSeance.fin.confirmer") }));
    await waitFor(() => expect(appels.find((a) => a.url.endsWith("/terminer"))?.corps).toEqual({}));
  });

  it("« Terminer la séance » : « Annuler » ne termine rien", () => {
    afficher([vue(ex("e2"), 1)]);
    fireEvent.click(screen.getByRole("button", { name: `✓ ${t(`${P}.terminer`)}` }));
    const fenetre = document.querySelector("dialog.fenetre-fin-seance") as HTMLDialogElement;
    fireEvent.click(
      within(fenetre).getAllByRole("button", {
        name: t("web.prochaineSeance.fin.annuler"),
      })[0] as HTMLElement,
    );
    expect(fenetre.hasAttribute("open")).toBe(false);
    expect(appels.some((a) => a.url.endsWith("/terminer"))).toBe(false);
  });

  it("dictée locale possible : un micro (*) par champ, la note expliquée une seule fois", () => {
    class FausseReconnaissance {
      static available() {
        return Promise.resolve("available");
      }
      get processLocally() {
        return true;
      }
    }
    vi.stubGlobal("SpeechRecognition", FausseReconnaissance);
    afficher([]);
    fireEvent.click(screen.getByText(t(`${P}.notes.replier`)));
    const micros = screen.getAllByRole("button", { name: /^Dicter : / });
    expect(micros).toHaveLength(3);
    expect(micros[0]?.getAttribute("aria-label")).toContain(t("web.dictee.locale"));
    expect(micros[0]?.querySelector("svg")).toBeTruthy();
    expect(micros[0]?.textContent).toBe("*");
    expect(screen.getAllByText(t("web.dictee.locale"))).toHaveLength(1);
    expect(screen.queryByText(t("web.dictee.indisponible"))).toBeNull();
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
    expect((await screen.findAllByText(t("web.dictee.indisponible"))).length).toBeGreaterThan(0);
  });
});
