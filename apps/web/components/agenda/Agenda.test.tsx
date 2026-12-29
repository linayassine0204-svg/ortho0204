import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lundiDe, t } from "@app/shared";
import { Agenda, type DonneesAgenda } from "./Agenda";

const A = "web.agenda";
const R = "web.rendezVous";

// Semaine du lundi 30 novembre 2026 ; aujourd'hui : mardi 1er décembre.
const donnees = (lundi = "2026-11-30"): DonneesAgenda => ({
  lundi,
  jours: Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${lundi}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  }),
  aujourdhui: "2026-12-01",
  rendezVous:
    lundi === "2026-11-30"
      ? [
          {
            id: "rv1",
            patientId: "p1",
            date: "2026-12-02",
            heure: "14:00",
            dureeMinutes: 45,
            prenom: "Léa",
            nom: "Exemple",
          },
        ]
      : [],
  patients: [
    { id: "p1", prenom: "Léa", nom: "Exemple" },
    { id: "p2", prenom: "Tom", nom: "Exemple" },
  ],
});

let appels: { url: string; methode: string; corps: unknown }[] = [];

beforeEach(() => {
  appels = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const corps = init.body ? JSON.parse(String(init.body)) : undefined;
      appels.push({ url, methode: init.method ?? "GET", corps });
      const json = (d: unknown, status = 200) =>
        new Response(JSON.stringify(d), {
          status,
          headers: { "content-type": "application/json" },
        });
      if (url.startsWith("/api/agenda")) {
        const semaine = new URL(url, "http://x").searchParams.get("semaine") ?? "2026-11-30";
        return json(donnees(lundiDe(semaine)));
      }
      if (url === "/api/rendez-vous" && corps?.heure === "14:15") {
        return json({ erreur: { code: "creneau_pris", message: t("erreurs.creneauPris") } }, 409);
      }
      return json({ rendezVous: null, prochainRendezVous: null }, 200);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const fenetre = () => document.querySelector("dialog.fenetre-rendez-vous") as HTMLDialogElement;

describe("<Agenda>", () => {
  it("la semaine : 7 jours, les rendez-vous à leur heure, le nombre", () => {
    render(<Agenda initial={donnees()} />);
    expect(
      screen.getByRole("heading", { name: /Semaine du 30 novembre au 6 décembre/ }),
    ).toBeTruthy();
    expect(screen.getByText(t(`${A}.total`, { n: 1 }))).toBeTruthy();
    const mercredi = screen.getByRole("region", { name: "mercredi 2 décembre" });
    expect(within(mercredi).getByRole("button", { name: "14 h : Léa Exemple" })).toBeTruthy();
    // Jour passé : pas de créneau cliquable.
    const lundi = screen.getByRole("region", { name: "lundi 30 novembre" });
    expect(within(lundi).queryAllByRole("button", { name: /Nouveau rendez-vous/ })).toHaveLength(0);
  });

  it("clic sur un créneau libre : jour et heure déjà remplis ; on choisit le patient", async () => {
    render(<Agenda initial={donnees()} />);
    fireEvent.click(
      screen.getByRole("button", {
        name: t(`${A}.creneauLibre`, { jour: "jeudi 3 décembre", heure: "9 h 30" }),
      }),
    );
    expect(fenetre().hasAttribute("open")).toBe(true);
    const f = within(fenetre());
    expect((f.getByLabelText(t(`${R}.date`)) as HTMLInputElement).value).toBe("2026-12-03");
    expect((f.getByLabelText(t(`${R}.heure`)) as HTMLInputElement).value).toBe("09:30");
    // Le patient : on tape le début du nom, il apparaît dessous.
    const saisie = f.getByRole("combobox", { name: t(`${R}.patient`) });
    fireEvent.focus(saisie);
    fireEvent.change(saisie, { target: { value: "to" } });
    const options = f.getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["Tom Exemple"]);
    fireEvent.mouseDown(options[0] as HTMLElement);
    expect((saisie as HTMLInputElement).value).toBe("Tom Exemple");
    expect(f.queryByRole("listbox")).toBeNull();
    fireEvent.click(f.getByRole("button", { name: t(`${R}.prendre`) }));
    await waitFor(() =>
      expect(appels.find((a) => a.methode === "POST")).toEqual({
        url: "/api/rendez-vous",
        methode: "POST",
        corps: { patientId: "p2", date: "2026-12-03", heure: "09:30", dureeMinutes: 30 },
      }),
    );
    // Puis la semaine est rechargée.
    await waitFor(() => expect(appels.at(-1)?.url).toBe("/api/agenda?semaine=2026-11-30"));
    expect(fenetre().hasAttribute("open")).toBe(false);
  });

  it("créneau déjà pris : le message s'affiche dans la fenêtre", async () => {
    render(<Agenda initial={donnees()} />);
    fireEvent.click(screen.getByRole("button", { name: `+ ${t(`${A}.nouveau`)}` }));
    const f = within(fenetre());
    // Clavier : flèche bas, Entrée.
    const saisie = f.getByRole("combobox", { name: t(`${R}.patient`) });
    fireEvent.change(saisie, { target: { value: "exe" } });
    fireEvent.keyDown(saisie, { key: "ArrowDown" });
    fireEvent.keyDown(saisie, { key: "Enter" });
    expect((saisie as HTMLInputElement).value).toBe("Tom Exemple");
    fireEvent.change(f.getByLabelText(t(`${R}.date`)), { target: { value: "2026-12-02" } });
    fireEvent.change(f.getByLabelText(t(`${R}.heure`)), { target: { value: "14:15" } });
    fireEvent.click(f.getByRole("button", { name: t(`${R}.prendre`) }));
    expect(await f.findByText(t("erreurs.creneauPris"))).toBeTruthy();
    expect(fenetre().hasAttribute("open")).toBe(true);
  });

  it("sans patient choisi, ou durée illisible : message, rien n'est envoyé", () => {
    render(<Agenda initial={donnees()} />);
    fireEvent.click(screen.getByRole("button", { name: `+ ${t(`${A}.nouveau`)}` }));
    const f = within(fenetre());
    fireEvent.change(f.getByRole("combobox", { name: t(`${R}.patient`) }), {
      target: { value: "zzz" },
    });
    expect(f.getByText(t(`${R}.aucunPatient`))).toBeTruthy();
    fireEvent.change(f.getByLabelText(t(`${R}.date`)), { target: { value: "2026-12-04" } });
    fireEvent.click(f.getByRole("button", { name: t(`${R}.prendre`) }));
    expect(f.getByText(t(`${R}.patientManquant`))).toBeTruthy();
    fireEvent.change(f.getByLabelText(t(`${R}.duree`)), { target: { value: "bientôt" } });
    expect(f.getAllByText(t(`${R}.dureeInvalide`)).length).toBeGreaterThan(0);
    expect(appels.some((a) => a.methode === "POST")).toBe(false);
  });

  it("clic sur un rendez-vous : le déplacer, ou le supprimer (avec confirmation)", async () => {
    render(<Agenda initial={donnees()} />);
    fireEvent.click(screen.getByRole("button", { name: "14 h : Léa Exemple" }));
    const f = within(fenetre());
    expect(f.getByRole("heading", { name: t(`${R}.de`, { nom: "Léa Exemple" }) })).toBeTruthy();
    expect(f.getByRole("link", { name: t(`${R}.ouvrirDossier`) }).getAttribute("href")).toBe(
      "/patients/p1/fiche",
    );
    fireEvent.change(f.getByLabelText(t(`${R}.heure`)), { target: { value: "15:00" } });
    expect((f.getByLabelText(t(`${R}.duree`)) as HTMLInputElement).value).toBe("45 min");
    fireEvent.change(f.getByLabelText(t(`${R}.duree`)), { target: { value: "1 h 30" } });
    fireEvent.click(f.getByRole("button", { name: t(`${R}.enregistrer`) }));
    await waitFor(() =>
      expect(appels.find((a) => a.methode === "PATCH")).toEqual({
        url: "/api/rendez-vous/rv1",
        methode: "PATCH",
        corps: { date: "2026-12-02", heure: "15:00", dureeMinutes: 90 },
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "14 h : Léa Exemple" }));
    const g = within(fenetre());
    fireEvent.click(g.getByRole("button", { name: t(`${R}.supprimer`) }));
    expect(appels.some((a) => a.methode === "DELETE")).toBe(false);
    fireEvent.click(g.getByRole("button", { name: t(`${R}.confirmerSuppression`) }));
    await waitFor(() =>
      expect(appels.find((a) => a.methode === "DELETE")?.url).toBe("/api/rendez-vous/rv1"),
    );
  });

  it("semaine suivante, puis « Aujourd'hui »", async () => {
    render(<Agenda initial={donnees()} />);
    fireEvent.click(screen.getByRole("button", { name: t(`${A}.suivante`) }));
    await screen.findByRole("heading", { name: /Semaine du 7 décembre au 13 décembre/ });
    expect(screen.getByText(t(`${A}.aucun`))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t(`${A}.aujourdhui`) }));
    await screen.findByRole("heading", { name: /Semaine du 30 novembre/ });
    expect(appels.map((a) => a.url)).toEqual([
      "/api/agenda?semaine=2026-12-07",
      "/api/agenda?semaine=2026-12-01",
    ]);
  });
});
