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
      if (url.startsWith("/api/rendez-vous")) {
        const rv = { id: "rv1", patientId: "p1", ...corps };
        return json({ rendezVous: rv, prochainRendezVous: rv }, 201);
      }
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
  prochainRendezVous: { date: string; heure: string } | null = null,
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
        historique: {
          e1: {
            seances: 2,
            derniereSeance: "2026-11-20",
            niveau: 1,
            niveauDepuis: "2026-11-13",
            maison: 3,
            derniereMaison: "2026-11-26",
            scoreMoyen: null,
            dernierScore: null,
            ressentis: { FACILE: 0, MOYEN: 0, DIFFICILE: 0 },
          },
        },
        prochainRendezVous: prochainRendezVous && {
          id: "rv1",
          patientId: "p1",
          dureeMinutes: 30,
          ...prochainRendezVous,
        },
        creneauHabituel: { heure: "17:00", dureeMinutes: 30 },
        // Mardi 1er décembre 2026.
        aujourdhui: "2026-12-01",
      }}
      exercices={exercices}
      categories={[categorie]}
    />,
  );
}

const panneau = () => document.querySelector("dialog.tiroir-bibliotheque") as HTMLDialogElement;
const fenetre = () => document.querySelector("dialog.fenetre-exercice") as HTMLDialogElement;
const tableau = () => screen.getByRole("table", { name: t(`${G}.actuel`) });
const ligne = (titre: string) => within(tableau()).getByRole("row", { name: titre });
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
      await screen.findByRole("row", { name: ex.titre });
    }
    expect(appels.filter((a) => a.url.endsWith("/programme/elements")).map((a) => a.corps)).toEqual(
      [
        { exerciceId: "e1", niveau: 1 },
        { exerciceId: "e2", niveau: 2 },
        { exerciceId: "e3", niveau: 3 },
      ],
    );
    expect(screen.getByText(/3 exercices · 9 fois par semaine en tout/)).toBeTruthy();
    // La croix ferme le panneau.
    fireEvent.click(p.getByRole("button", { name: t("web.exercices.panneauFermer") }));
    expect(panneau().hasAttribute("open")).toBe(false);
  });

  it("tableau : « déjà fait N× » sous le nom, ou « Jamais fait »", () => {
    afficher([
      element(exercices[0] as ExerciceBibliotheque, 1, 1),
      element(exercices[2] as ExerciceBibliotheque, 1, 2),
    ]);
    expect(within(ligne("Sons ch / j")).getByRole("button", { name: "déjà fait 5×" })).toBeTruthy();
    expect(within(ligne(exercices[2]?.titre ?? "")).getByText("Jamais fait")).toBeTruthy();
  });

  it("tableau : niveau 1 · 2 · 3 en un clic (PATCH), ordre ↑ (PUT), retrait (DELETE)", async () => {
    afficher([
      element(exercices[0] as ExerciceBibliotheque, 1, 1),
      element(exercices[2] as ExerciceBibliotheque, 1, 2),
    ]);
    const niveau2 = within(ligne("Sons ch / j")).getByRole("button", {
      name: t("web.bibliotheque.niveauCourt", { niveau: 2 }),
    });
    expect(niveau2.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(niveau2);
    await waitFor(() =>
      expect(appels[0]).toMatchObject({
        url: "/api/patients/p1/programme/elements/el1",
        methode: "PATCH",
        corps: { niveau: 2 },
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: `${t("web.exercices.monter")} : Grimaces` }),
    );
    await waitFor(() => expect(appels.at(-1)?.url).toBe("/api/patients/p1/programme/ordre"));
    fireEvent.click(screen.getByRole("button", { name: `${t(`${G}.retirer`)} : Grimaces` }));
    await waitFor(() => expect(appels.at(-1)?.methode).toBe("DELETE"));
    await waitFor(() =>
      expect(within(tableau()).queryByRole("row", { name: "Grimaces" })).toBeNull(),
    );
  });

  it("une case par jour : un clic coche ; sans jour, on choisit le nombre de fois ; total par jour", async () => {
    afficher([element(exercices[1] as ExerciceBibliotheque, 2, 1)]);
    const l = () => ligne("Le lion qui ronronne");
    // Sans jour fixe : nombre de fois au choix, listé « quand vous voulez ».
    const fois = within(l()).getByRole("combobox", { name: /Fois par semaine : Le lion/ });
    expect((fois as HTMLSelectElement).value).toBe("3");
    expect(screen.getByText(/Le lion qui ronronne \(3 fois \/ sem\.\)/)).toBeTruthy();
    fireEvent.change(fois, { target: { value: "5" } });
    await waitFor(() => expect(appels.at(-1)?.corps).toEqual({ foisParSemaine: 5 }));

    const lundi = () =>
      within(l()).getByRole("button", {
        name: `${t(`${G}.joursLongs.LUNDI`)} : Le lion qui ronronne`,
      });
    expect(lundi().getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(lundi());
    await waitFor(() => expect(appels.at(-1)?.corps).toEqual({ jours: ["LUNDI"] }));
    await waitFor(() => expect(lundi().getAttribute("aria-pressed")).toBe("true"));
    // Un jour coché : le nombre de fois suit les jours, plus de liste.
    expect(within(l()).queryByRole("combobox", { name: /Fois par semaine/ })).toBeNull();
    const pied = within(tableau()).getAllByRole("row").at(-1) as HTMLElement;
    expect(within(pied).getAllByRole("cell")[0]?.textContent).toBe("1");
  });

  it("prochaine séance = prochain rendez-vous ; « Déplacer » le change dans l'agenda", async () => {
    afficher([element(exercices[1] as ExerciceBibliotheque, 2, 1)], [], {
      date: "2026-12-22",
      heure: "17:00",
    });
    expect(screen.getByText("mardi 22 décembre à 17 h")).toBeTruthy();
    expect(screen.getByText(/dans 3 semaines/)).toBeTruthy();
    expect(within(tableau()).queryByText("Total")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: t("web.prochaineSeance.deplacer") }));
    const f = within(document.querySelector("dialog.fenetre-rendez-vous") as HTMLElement);
    fireEvent.change(f.getByLabelText(t("web.rendezVous.date")), {
      target: { value: "2026-12-08" },
    });
    // Durée saisie au clavier.
    fireEvent.change(f.getByLabelText(t("web.rendezVous.duree")), { target: { value: "1h10" } });
    fireEvent.click(f.getByRole("button", { name: t("web.rendezVous.enregistrer") }));
    await waitFor(() =>
      expect(appels.at(-1)).toMatchObject({
        url: "/api/rendez-vous/rv1",
        methode: "PATCH",
        corps: { date: "2026-12-08", heure: "17:00", dureeMinutes: 70 },
      }),
    );
    await screen.findByText("mardi 8 décembre à 17 h");
  });

  it("sans rendez-vous : « Prendre rendez-vous » (heure habituelle proposée)", async () => {
    afficher([element(exercices[1] as ExerciceBibliotheque, 2, 1)]);
    expect(screen.getByText(t("web.prochaineSeance.programme.sansDate"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t("web.prochaineSeance.prendre") }));
    const f = within(document.querySelector("dialog.fenetre-rendez-vous") as HTMLElement);
    expect((f.getByLabelText(t("web.rendezVous.heure")) as HTMLInputElement).value).toBe("17:00");
    fireEvent.change(f.getByLabelText(t("web.rendezVous.date")), {
      target: { value: "2026-12-15" },
    });
    fireEvent.click(f.getByRole("button", { name: "Durée : 45 min" }));
    fireEvent.click(f.getByRole("button", { name: t("web.rendezVous.prendre") }));
    await waitFor(() =>
      expect(appels.at(-1)).toMatchObject({
        url: "/api/rendez-vous",
        methode: "POST",
        corps: { patientId: "p1", date: "2026-12-15", heure: "17:00", dureeMinutes: 45 },
      }),
    );
    await screen.findByText("mardi 15 décembre à 17 h");
  });

  it("3 étapes : semaine type, récap jour par jour, partager ; pas de mot pour la famille", async () => {
    afficher([element(exercices[1] as ExerciceBibliotheque, 2, 1)]);
    expect(screen.getByRole("heading", { name: /Semaine type de Léa/ })).toBeTruthy();
    const recap = () => screen.getByRole("list", { name: "Récap de la semaine de Léa" });
    expect(screen.getByRole("heading", { name: /Récap de la semaine de Léa/ })).toBeTruthy();
    expect(within(recap()).getAllByText(t(`${G}.semaine.repos`))).toHaveLength(7);
    expect(screen.queryByRole("button", { name: /mot pour la famille/i })).toBeNull();

    fireEvent.click(
      within(ligne("Le lion qui ronronne")).getByRole("button", {
        name: `${t(`${G}.joursLongs.MARDI`)} : Le lion qui ronronne`,
      }),
    );
    await waitFor(() =>
      expect(
        within(within(recap()).getByRole("listitem", { name: "Mardi" })).getByText(
          "Le lion qui ronronne",
        ),
      ).toBeTruthy(),
    );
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
    expect(
      within(grimaces).getByText(new RegExp(t(`${G}.suggestions.raisons.VU_EN_SEANCE`))),
    ).toBeTruthy();
    expect((within(grimaces).getByRole("combobox") as HTMLSelectElement).value).toBe("2");
  });

  it("« Ajouter » : l'exercice passe dans le programme, au niveau choisi", async () => {
    afficher();
    const lion = within(liste()).getByRole("listitem", { name: "Le lion qui ronronne" });
    fireEvent.change(within(lion).getByRole("combobox"), { target: { value: "3" } });
    fireEvent.click(
      within(lion).getByRole("button", { name: `${t(`${G}.ajouter`)} : Le lion qui ronronne` }),
    );
    await screen.findByRole("row", { name: "Le lion qui ronronne" });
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
