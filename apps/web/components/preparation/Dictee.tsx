"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { t } from "@app/shared";
import {
  constructeurDictee,
  demarrerDictee,
  dicteeLocalePossible,
  etatDictee,
  installerDictee,
} from "@/lib/client/dictee";

const abonnementVide = () => () => {};

/**
 * La dictée locale est-elle possible dans ce navigateur ? null côté serveur (inconnu).
 * Rien n'est lancé : on regarde seulement si le navigateur la propose.
 */
export function useDicteePossible(): boolean | null {
  return useSyncExternalStore(
    abonnementVide,
    () => dicteeLocalePossible(constructeurDictee()),
    () => null,
  );
}

/** Icône de micro (dessin simple, sans texte). */
function IconeMicro() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path
        d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

type Etat = "pret" | "verification" | "a-installer" | "installation" | "ecoute" | "indisponible";

/**
 * Micro à côté d'un champ de notes (l'astérisque renvoie à la note « reconnue sur cet
 * ordinateur », affichée une fois sous les champs). La voix n'est reconnue que SUR
 * l'ordinateur : si le navigateur ne le garantit pas, pas de dictée (saisie au clavier).
 * La disponibilité locale n'est vérifiée qu'au clic (rien n'est lancé à l'ouverture).
 */
export function Dictee({
  libelle,
  onTexte,
}: {
  libelle: string;
  onTexte: (texte: string) => void;
}) {
  const possible = useDicteePossible();
  const [etat, setEtat] = useState<Etat>("pret");
  const [erreur, setErreur] = useState(false);
  const arreter = useRef<(() => void) | null>(null);

  // Arrêt de la dictée en quittant la page.
  useEffect(() => () => arreter.current?.(), []);

  if (!possible) return null;
  const C = constructeurDictee();
  if (etat === "indisponible" || !dicteeLocalePossible(C)) {
    return <span className="statut statut-attente">{t("web.preparation.notes.dicteeCourt")}</span>;
  }

  function demarrer(C: NonNullable<ReturnType<typeof constructeurDictee>>) {
    setErreur(false);
    arreter.current = demarrerDictee(C, {
      onTexte,
      onFin: () => {
        arreter.current = null;
        setEtat("pret");
      },
      onErreur: () => setErreur(true),
    });
    setEtat(arreter.current ? "ecoute" : "indisponible");
  }

  async function cliquer() {
    if (!C) return;
    if (etat === "ecoute") {
      arreter.current?.();
      return;
    }
    setEtat("verification");
    const dispo = await etatDictee(C);
    if (dispo === "locale") demarrer(C);
    else setEtat(dispo);
  }

  if (etat === "a-installer" || etat === "installation") {
    return (
      <button
        type="button"
        className="bouton-lien"
        disabled={etat === "installation"}
        onClick={async () => {
          if (!C) return;
          setEtat("installation");
          setEtat((await installerDictee(C)) ? "pret" : "indisponible");
        }}
      >
        {etat === "installation"
          ? t("web.preparation.notes.installation")
          : t("web.preparation.notes.installer")}
      </button>
    );
  }

  const ecoute = etat === "ecoute";
  const action = ecoute ? t("web.preparation.notes.arreter") : t("web.preparation.notes.dicter");
  return (
    <span className="dictee">
      <button
        type="button"
        className={`bouton-micro ${ecoute ? "actif" : ""}`}
        aria-pressed={ecoute}
        aria-label={`${action} : ${libelle} (${t("web.preparation.notes.dicteeLocale")})`}
        title={`${action} — ${t("web.preparation.notes.dicteeLocale")}`}
        disabled={etat === "verification"}
        onClick={cliquer}
      >
        <IconeMicro />
        <sup aria-hidden="true">*</sup>
      </button>
      {ecoute && (
        <span className="statut statut-ecoute" role="status">
          {t("web.preparation.notes.ecoute")}
        </span>
      )}
      {erreur && (
        <span className="statut statut-attente">{t("web.preparation.notes.dicteeErreur")}</span>
      )}
    </span>
  );
}
