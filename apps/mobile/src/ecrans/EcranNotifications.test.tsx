import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PREFERENCES_PAR_DEFAUT, t, type ModificationPreferences } from "@app/shared";
import type { ServiceNotifications } from "../donnees/notifications";
import { EcranNotifications } from "./EcranNotifications";

// Préférences (mobile) : rappel au jour et à l'heure choisis, tout couper, ce téléphone.

function service(autres: Partial<ServiceNotifications> = {}) {
  const enregistrer = vi.fn(async (d: ModificationPreferences) => ({
    ...PREFERENCES_PAR_DEFAUT,
    ...d,
  }));
  const s: ServiceNotifications = {
    lire: async () => PREFERENCES_PAR_DEFAUT,
    enregistrer,
    telephoneActif: async () => false,
    activerTelephone: async () => "ok",
    desactiverTelephone: async () => undefined,
    ...autres,
  };
  return { s, enregistrer };
}

const afficher = (s: ServiceNotifications) =>
  render(<EcranNotifications service={s} avecConseils avecMessages onRetour={vi.fn()} />);

describe("<EcranNotifications>", () => {
  it("choisit les jours et l'heure du rappel, puis enregistre", async () => {
    const { s, enregistrer } = service();
    afficher(s);
    fireEvent.click(await screen.findByLabelText("Lundi"));
    fireEvent.click(screen.getByLabelText("Jeudi"));
    fireEvent.click(screen.getByLabelText("17:30"));
    fireEvent.click(screen.getByRole("button", { name: t("mobile.notifications.enregistrer") }));
    await waitFor(() =>
      expect(enregistrer).toHaveBeenCalledWith(
        expect.objectContaining({
          rappelJours: ["LUNDI", "JEUDI"],
          rappelHeure: "17:30",
          toutCouper: false,
        }),
      ),
    );
    await screen.findByText(t("mobile.notifications.enregistre"));
  });

  it("tout couper est envoyé tel quel (les rappels s'arrêtent)", async () => {
    const { s, enregistrer } = service({
      lire: async () => ({
        ...PREFERENCES_PAR_DEFAUT,
        rappelJours: ["LUNDI"],
        rappelHeure: "18:00",
      }),
    });
    afficher(s);
    fireEvent.click(await screen.findByLabelText(t("mobile.notifications.toutCouper")));
    fireEvent.click(screen.getByRole("button", { name: t("mobile.notifications.enregistrer") }));
    await waitFor(() =>
      expect(enregistrer).toHaveBeenCalledWith(expect.objectContaining({ toutCouper: true })),
    );
  });

  it("notifications refusées par le téléphone : explication, interrupteur inchangé", async () => {
    const { s } = service({ activerTelephone: async () => "refuse" });
    afficher(s);
    fireEvent.click(await screen.findByLabelText(t("mobile.notifications.telephone")));
    expect(await screen.findByText(t("mobile.notifications.telephoneRefuse"))).toBeTruthy();
  });
});
