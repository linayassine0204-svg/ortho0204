import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PREFERENCES_PAR_DEFAUT, t } from "@app/shared";
import { FormulairePreferences } from "./FormulairePreferences";

// Préférences de notification (web) : rappel au jour et à l'heure choisis, tout couper,
// variante orthophoniste (alerte d'inactivité). API simulée.

const N = "web.notifications";
let appels: { url: string; corps: Record<string, unknown> }[];
beforeEach(() => {
  appels = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const corps = JSON.parse(String(init.body)) as Record<string, unknown>;
      appels.push({ url, corps });
      return new Response(
        JSON.stringify({ preferences: { ...PREFERENCES_PAR_DEFAUT, ...corps } }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      );
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("<FormulairePreferences>", () => {
  it("famille : choisir les jours et l'heure du rappel", async () => {
    render(<FormulairePreferences initial={PREFERENCES_PAR_DEFAUT} variante="famille" />);
    expect(screen.getByText(t(`${N}.sansRappel`))).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Mercredi"));
    fireEvent.click(screen.getByLabelText("Lundi"));
    fireEvent.change(screen.getByLabelText(t(`${N}.heure`)), { target: { value: "17:30" } });
    fireEvent.click(screen.getByRole("button", { name: t(`${N}.enregistrer`) }));
    await waitFor(() =>
      expect(appels[0]).toMatchObject({
        url: "/api/notifications/preferences",
        corps: { rappelJours: ["LUNDI", "MERCREDI"], rappelHeure: "17:30", toutCouper: false },
      }),
    );
    await screen.findByText(t(`${N}.enregistre`));
  });

  it("tout couper : les autres réglages sont désactivés et l'envoi le précise", async () => {
    render(
      <FormulairePreferences
        initial={{ ...PREFERENCES_PAR_DEFAUT, rappelJours: ["LUNDI"], rappelHeure: "18:00" }}
        variante="famille"
      />,
    );
    fireEvent.click(screen.getByLabelText(t(`${N}.toutCouper`)));
    expect(screen.getByLabelText(t(`${N}.conseils`)).matches(":disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: t(`${N}.enregistrer`) }));
    await waitFor(() => expect(appels[0]?.corps.toutCouper).toBe(true));
  });

  it("orthophoniste : e-mails et alerte d'inactivité, pas de rappel d'exercices", async () => {
    render(<FormulairePreferences initial={PREFERENCES_PAR_DEFAUT} variante="ortho" />);
    expect(screen.queryByText(t(`${N}.jours`))).toBeNull();
    fireEvent.click(screen.getByLabelText(t(`${N}.alertes`)));
    fireEvent.click(screen.getByRole("button", { name: t(`${N}.enregistrer`) }));
    await waitFor(() =>
      expect(appels[0]?.corps).toEqual({
        toutCouper: false,
        emails: true,
        alertesInactivite: false,
      }),
    );
  });
});
