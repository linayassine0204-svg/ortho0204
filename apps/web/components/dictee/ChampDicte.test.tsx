import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "@app/shared";
import { ChampDicte, NoteDictee } from "./ChampDicte";

// Champ avec micro : utilisé pour les textes rédigés (notes, bilans, mot pour la famille,
// conseils). Micro seulement si le navigateur reconnaît la voix SUR l'ordinateur.

class ReconnaissanceLocale {
  static available() {
    return Promise.resolve("available");
  }
  get processLocally() {
    return true;
  }
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("<ChampDicte>", () => {
  it("dictée locale possible : micro (*) à côté du libellé, note expliquée une fois", () => {
    vi.stubGlobal("SpeechRecognition", ReconnaissanceLocale);
    render(
      <>
        <ChampDicte id="a" libelle="Notes" value="" onChange={() => {}} />
        <ChampDicte id="b" libelle="Mot pour la famille" value="" onChange={() => {}} />
        <NoteDictee />
      </>,
    );
    expect(screen.getByRole("button", { name: /^Dicter : Notes/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Dicter : Mot pour la famille/ })).toBeTruthy();
    expect(screen.getAllByText(t("web.dictee.locale"))).toHaveLength(1);
  });

  it("sans reconnaissance locale : pas de micro, on écrit au clavier", () => {
    render(
      <>
        <ChampDicte id="a" libelle="Notes" value="" onChange={() => {}} />
        <NoteDictee />
      </>,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(t("web.dictee.indisponible"))).toBeTruthy();
  });

  it("champ libre (dans un formulaire) : la valeur part avec le formulaire", () => {
    render(
      <form data-testid="f">
        <ChampDicte id="n" name="notes" libelle="Notes" libelleCache defaultValue="Avant" />
      </form>,
    );
    const champ = screen.getByLabelText("Notes") as HTMLTextAreaElement;
    expect(champ.value).toBe("Avant");
    fireEvent.change(champ, { target: { value: "Après (fictif)" } });
    const donnees = new FormData(screen.getByTestId("f") as HTMLFormElement);
    expect(donnees.get("notes")).toBe("Après (fictif)");
  });
});
