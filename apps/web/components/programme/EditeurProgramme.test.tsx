import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contenuProgramme, t, type ExerciceBibliotheque } from "@app/shared";
import { EditeurProgramme } from "./EditeurProgramme";

// Écran Programme (même modèle que la Préparation) : liste compacte, bibliothèque dans un
// panneau latéral (même composant <BibliothequeSelecteur>), détail d'un exercice, réglages
// (rythme, jours, mot) sous la ligne, envoi dans la barre du bas. API simulée.

const categorie = { id: "c1", nom: "Articulation et parole", slug: "articulation" };
function exercice(id: string, titre: string): ExerciceBibliotheque {
  return {
    id,
    titre,
    description: "Description fictive.",
    apercuConsigne: "Consigne courte.",
    apercuImage: null,
    materiel: [],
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
  exercice("e1", "Sons ch / j"),
  exercice("e2", "Le lion qui ronronne"),
  exercice("e3", "Grimaces"),
];
const patient = { id: "p1", prenom: "Léa", age: 7, pathologies: ["articulation"] };

/** Élément tel que le renvoie l'API. */
function element(ex: ExerciceBibliotheque, niveau: number, n: number) {
  return contenuProgramme([
    {
      id: `el${n}`,
      ordre: n,
      niveau,
      foisParSemaine: 3,
      jours: [],
      motFamille: null,
      exercice: { ...ex, niveaux: ex.niveaux },
    },
  ])[0];
}

let appels: { url: string; methode: string; corps: unknown }[];

beforeEach(() => {
  appels = [];
  let n = 0;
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
      if (url.endsWith("/programme/elements")) {
        const ex = exercices.find((e) => e.id === corps.exerciceId) as ExerciceBibliotheque;
        n += 1;
        return json({ element: element(ex, corps.niveau, n) }, 201);
      }
      if (url.includes("/programme/elements/") && init.method === "PATCH") {
        const base = element(exercices[1] as ExerciceBibliotheque, corps.niveau ?? 2, 1);
        return json({ element: { ...base, ...corps } });
      }
      if (url.endsWith("/envoi"))
        return json({ version: { numero: 1, envoyeLe: "2026-11-27T10:00:00Z" } }, 201);
      return new Response(null, { status: 204 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const G = "web.programme";

function afficher(
  elements = [] as ReturnType<typeof element>[],
  vusEnSeance: { exerciceId: string; niveau: number }[] = [],
) {
  render(
    <EditeurProgramme
      patient={patient}
      initial={{
        elements: elements as NonNullable<ReturnType<typeof element>>[],
        derniereVersion: null,
        modifieDepuisEnvoi: false,
        destinataires: [{ id: "u1", prenom: "Julie", nom: "Exemple" }],
        vusEnSeance,
      }}
      exercices={exercices}
      categories={[categorie]}
    />,
  );
}

const panneau = () => document.querySelector("dialog.tiroir-bibliotheque") as HTMLDialogElement;
const fenetre = () => document.querySelector("dialog.fenetre-exercice") as HTMLDialogElement;
const liste = () => screen.getByRole("list", { name: t(`${G}.actuel`) });
const ouvrirBibliotheque = () =>
  fireEvent.click(
    screen.getByRole("button", { name: `+ ${t("web.exercices.ajouterBibliotheque")}` }),
  );

describe("<EditeurProgramme> : composer", () => {
  it("la bibliothèque s'ouvre dans un panneau ; 3 exercices ajoutés au niveau choisi", async () => {
    afficher();
    expect(screen.getByText(t(`${G}.vide`))).toBeTruthy();
    expect(panneau().hasAttribute("open")).toBe(false);
    ouvrirBibliotheque();
    expect(panneau().hasAttribute("open")).toBe(true);
    const p = within(panneau());
    // Filtres pré-réglés sur le patient.
    expect((p.getByLabelText(t("web.bibliotheque.age")) as HTMLInputElement).value).toBe("7");

    for (const [i, ex] of exercices.entries()) {
      fireEvent.click(p.getByRole("button", { name: new RegExp(ex.titre) }));
      fireEvent.click(p.getByLabelText(t("web.bibliotheque.niveauCourt", { niveau: i + 1 })));
      fireEvent.click(p.getByRole("button", { name: new RegExp(`^${t(`${G}.ajouter`)}`) }));
      await screen.findByRole("listitem", { name: ex.titre });
    }
    expect(appels.filter((a) => a.url.endsWith("/programme/elements")).map((a) => a.corps)).toEqual(
      [
        { exerciceId: "e1", niveau: 1 },
        { exerciceId: "e2", niveau: 2 },
        { exerciceId: "e3", niveau: 3 },
      ],
    );
    expect(within(liste()).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText(/3 exercices · 9 fois par semaine en tout/)).toBeTruthy();
    // La croix ferme le panneau.
    fireEvent.click(p.getByRole("button", { name: t("web.exercices.panneauFermer") }));
    expect(panneau().hasAttribute("open")).toBe(false);
  });

  it("niveau changé dans la liste (PATCH), ordre ↓ (PUT), retrait (DELETE)", async () => {
    afficher([
      element(exercices[0] as ExerciceBibliotheque, 1, 1),
      element(exercices[2] as ExerciceBibliotheque, 1, 2),
    ]);
    fireEvent.change(
      screen.getByRole("combobox", { name: `${t("web.exercices.niveau")} : Sons ch / j` }),
      { target: { value: "2" } },
    );
    await waitFor(() =>
      expect(appels[0]).toMatchObject({
        url: "/api/patients/p1/programme/elements/el1",
        methode: "PATCH",
        corps: { niveau: 2 },
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: `${t("web.exercices.descendre")} : Grimaces` }),
    );
    expect(
      screen.getByRole("button", { name: `${t("web.exercices.descendre")} : Grimaces` }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: `${t(`${G}.retirer`)} : Grimaces` }));
    await waitFor(() => expect(appels.at(-1)?.methode).toBe("DELETE"));
    await waitFor(() =>
      expect(within(liste()).queryByRole("listitem", { name: "Grimaces" })).toBeNull(),
    );
  });

  it("jours dans la ligne : un clic coche le jour ; sans jour, on choisit le nombre de fois", async () => {
    afficher([element(exercices[1] as ExerciceBibliotheque, 2, 1)]);
    const semaine = () => screen.getByRole("list", { name: "Vérifier la semaine de Léa" });
    const ligne = () => within(liste()).getByRole("listitem", { name: "Le lion qui ronronne" });
    // Sans jour fixe : nombre de fois au choix, « quand vous voulez » dans la semaine.
    const fois = within(ligne()).getByRole("combobox", { name: /Fois par semaine : Le lion/ });
    expect((fois as HTMLSelectElement).value).toBe("3");
    fireEvent.change(fois, { target: { value: "5" } });
    await waitFor(() => expect(appels.at(-1)?.corps).toEqual({ foisParSemaine: 5 }));
    expect(within(semaine()).getAllByText(t(`${G}.semaine.repos`))).toHaveLength(7);

    const lundi = within(ligne()).getByRole("button", { name: t(`${G}.joursLongs.LUNDI`) });
    expect(lundi.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(lundi);
    await waitFor(() => expect(appels.at(-1)?.corps).toEqual({ jours: ["LUNDI"] }));
    await waitFor(() =>
      expect(
        within(ligne())
          .getByRole("button", { name: t(`${G}.joursLongs.LUNDI`) })
          .getAttribute("aria-pressed"),
      ).toBe("true"),
    );
    // Un jour coché : le nombre de fois suit les jours, plus de liste.
    expect(within(ligne()).queryByRole("combobox", { name: /Fois par semaine/ })).toBeNull();
    expect(within(ligne()).getByText("1 fois / sem.")).toBeTruthy();
    const jourLundi = within(semaine()).getByRole("listitem", { name: "Lundi" });
    expect(within(jourLundi).getByText("Le lion qui ronronne")).toBeTruthy();
  });

  it("mot pour la famille : visible sous le nom ; clic → écrire, enregistrer", async () => {
    afficher([element(exercices[1] as ExerciceBibliotheque, 2, 1)]);
    const lien = screen.getByRole("button", {
      name: `${t(`${G}.motAjouter`)} : Le lion qui ronronne`,
    });
    expect(lien.textContent).toContain(t(`${G}.motAjouter`));
    fireEvent.click(lien);
    fireEvent.change(screen.getByLabelText(t(`${G}.mot`)), {
      target: { value: "Après le goûter (fictif)." },
    });
    fireEvent.click(screen.getByRole("button", { name: t(`${G}.enregistrerMot`) }));
    await waitFor(() =>
      expect(appels.at(-1)?.corps).toEqual({ motFamille: "Après le goûter (fictif)." }),
    );
    // La zone se referme et le mot s'affiche sous le nom.
    await waitFor(() => expect(screen.queryByLabelText(t(`${G}.mot`))).toBeNull());
    expect(
      screen.getByRole("button", { name: `${t(`${G}.motModifier`)} : Le lion qui ronronne` })
        .textContent,
    ).toContain("« Après le goûter (fictif). »");
  });

  it("3 étapes : choisir, vérifier la semaine, envoyer", () => {
    afficher();
    expect(screen.getByRole("heading", { name: /Choisir les exercices/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Vérifier la semaine de Léa/ })).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: t(`${G}.barre`) })).getByText(
        t(`${G}.etapes.envoyer`),
      ),
    ).toBeTruthy();
  });

  it("cliquer sur le nom ouvre le détail (maquette, 3 niveaux) ; on peut y changer le niveau", async () => {
    afficher([element(exercices[1] as ExerciceBibliotheque, 2, 1)]);
    fireEvent.click(
      screen.getByRole("button", {
        name: `${t("web.exercices.detailVoir")} : Le lion qui ronronne`,
      }),
    );
    expect(fenetre().hasAttribute("open")).toBe(true);
    const f = within(fenetre());
    expect(f.getByText(t(`${G}.dansLeProgramme`, { niveau: 2 }))).toBeTruthy();
    expect(f.getByRole("img", { name: /Aperçu fictif/ })).toBeTruthy();
    fireEvent.click(f.getByLabelText(t("web.bibliotheque.niveauCourt", { niveau: 3 })));
    fireEvent.click(
      f.getByRole("button", { name: t("web.exercices.changerNiveau", { niveau: "Niv. 3" }) }),
    );
    await waitFor(() => expect(appels.at(-1)?.corps).toEqual({ niveau: 3 }));
    await waitFor(() => expect(fenetre().hasAttribute("open")).toBe(false));
  });
});

describe("<EditeurProgramme> : suggestions", () => {
  const liste = () => screen.getByRole("list", { name: t(`${G}.suggestions.titre`) });
  const noms = () =>
    within(liste())
      .getAllByRole("listitem")
      .map((li) => li.getAttribute("aria-label"));

  it("d'abord la dernière séance (même niveau), puis du nouveau ; jamais ce qui est déjà au programme", () => {
    afficher(
      [element(exercices[0] as ExerciceBibliotheque, 1, 1)],
      [{ exerciceId: "e3", niveau: 2 }],
    );
    expect(noms()).toEqual(["Grimaces", "Le lion qui ronronne"]);
    const grimaces = within(liste()).getByRole("listitem", { name: "Grimaces" });
    expect(within(grimaces).getByText(t(`${G}.suggestions.raisons.VU_EN_SEANCE`))).toBeTruthy();
    expect((within(grimaces).getByRole("combobox") as HTMLSelectElement).value).toBe("2");
  });

  it("« Ajouter » : l'exercice passe dans le programme, au niveau choisi", async () => {
    afficher();
    const lion = within(liste()).getByRole("listitem", { name: "Le lion qui ronronne" });
    fireEvent.change(within(lion).getByRole("combobox"), { target: { value: "3" } });
    fireEvent.click(
      within(lion).getByRole("button", { name: `${t(`${G}.ajouter`)} : Le lion qui ronronne` }),
    );
    await screen.findByRole("listitem", { name: "Le lion qui ronronne" });
    expect(appels.at(-1)?.corps).toEqual({ exerciceId: "e2", niveau: 3 });
    expect(noms()).not.toContain("Le lion qui ronronne");
  });

  it("clic sur le nom : détail, et « Ajouter au programme » depuis la fenêtre", async () => {
    afficher();
    fireEvent.click(
      within(liste()).getByRole("button", { name: `${t("web.exercices.detailVoir")} : Grimaces` }),
    );
    const f = within(fenetre());
    expect(fenetre().hasAttribute("open")).toBe(true);
    expect(f.getByText(/Suggestions · Nouvel exercice/)).toBeTruthy();
    fireEvent.click(f.getByLabelText(t("web.bibliotheque.niveauCourt", { niveau: 2 })));
    fireEvent.click(
      f.getByRole("button", { name: t(`${G}.suggestions.ajouterNiveau`, { niveau: "Niv. 2" }) }),
    );
    await waitFor(() => expect(appels.at(-1)?.corps).toEqual({ exerciceId: "e3", niveau: 2 }));
    await waitFor(() => expect(fenetre().hasAttribute("open")).toBe(false));
  });

  it("« Écarter » et « Proposer d'autres suggestions » ; message quand il n'y en a plus", () => {
    afficher();
    expect(noms()).toHaveLength(3);
    fireEvent.click(
      screen.getByRole("button", { name: `${t(`${G}.suggestions.ecarter`)} : Grimaces` }),
    );
    expect(noms()).not.toContain("Grimaces");
    fireEvent.click(screen.getByRole("button", { name: t(`${G}.suggestions.autres`) }));
    expect(screen.getByText(t(`${G}.suggestions.aucuneAutre`, { prenom: "Léa" }))).toBeTruthy();
    expect(noms()).toHaveLength(2);
  });
});

describe("<EditeurProgramme> : envoi à la famille", () => {
  it("barre du bas : destinataires, « Envoyer à la famille », puis « À jour »", async () => {
    afficher([element(exercices[0] as ExerciceBibliotheque, 1, 1)]);
    const barre = within(screen.getByRole("region", { name: t(`${G}.barre`) }));
    expect(barre.getByText(t(`${G}.jamaisEnvoye`))).toBeTruthy();
    expect(barre.getByText(/Visible par : Julie Exemple/)).toBeTruthy();
    fireEvent.click(barre.getByRole("button", { name: t(`${G}.envoyer`) }));
    await barre.findByText(t(`${G}.envoiOk`, { numero: 1 }));
    expect(appels.at(-1)).toMatchObject({
      url: "/api/patients/p1/programme/envoi",
      methode: "POST",
    });
    expect(barre.getByText(/Envoyé le .* \(version 1\)/)).toBeTruthy();
    expect(
      (barre.getByRole("button", { name: `✓ ${t(`${G}.aJour`)}` }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
