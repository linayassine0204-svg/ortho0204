"use client";

import { useRef, useState } from "react";
import { t } from "@app/shared";
import { useFenetre } from "@/components/exercices/Fenetres";
import { Message } from "@/components/Message";
import { envoyerJson } from "@/lib/client/api";
import { ChoixDateSeance } from "./ProchaineSeance";

const N = "web.prochaineSeance.fin";

/**
 * Fenêtre « Terminer la séance » : on fixe la prochaine séance (fin du programme à la
 * maison) puis on termine. La séance est enregistrée dans la Fiche.
 */
export function FenetreFinSeance({
  ouvert,
  urlTerminer,
  prochaineSeance,
  aujourdhui,
  onFermer,
  onTerminee,
}: {
  ouvert: boolean;
  /** POST …/seances/:seanceId/terminer */
  urlTerminer: string;
  /** Date déjà fixée (proposée si elle est à venir). */
  prochaineSeance: string | null;
  aujourdhui: string;
  onFermer: () => void;
  onTerminee: () => Promise<void> | void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useFenetre(ref, ouvert);
  return (
    <dialog
      ref={ref}
      className="fenetre-fin-seance"
      aria-label={t(`${N}.titre`)}
      onClose={onFermer}
    >
      {ouvert && (
        <ContenuFin
          urlTerminer={urlTerminer}
          initiale={prochaineSeance && prochaineSeance > aujourdhui ? prochaineSeance : null}
          aujourdhui={aujourdhui}
          onFermer={onFermer}
          onTerminee={onTerminee}
        />
      )}
    </dialog>
  );
}

function ContenuFin({
  urlTerminer,
  initiale,
  aujourdhui,
  onFermer,
  onTerminee,
}: {
  urlTerminer: string;
  initiale: string | null;
  aujourdhui: string;
  onFermer: () => void;
  onTerminee: () => Promise<void> | void;
}) {
  const [date, setDate] = useState<string | null>(initiale);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function terminer() {
    setEnvoi(true);
    const r = await envoyerJson(urlTerminer, { prochaineSeance: date });
    setEnvoi(false);
    if (!r.ok) {
      setErreur(r.message);
      return;
    }
    onFermer();
    await onTerminee();
  }

  return (
    <div className="fenetre-contenu">
      <div className="fenetre-entete">
        <h2>{t(`${N}.titre`)}</h2>
        <button
          type="button"
          className="bouton-fermer"
          aria-label={t(`${N}.annuler`)}
          title={t(`${N}.annuler`)}
          onClick={onFermer}
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      <p>{t(`${N}.aide`)}</p>
      <h3 className="question-fin">{t(`${N}.question`)}</h3>
      <p className="aide">{t(`${N}.questionAide`)}</p>
      <ChoixDateSeance
        id="fin-seance-date"
        valeur={date}
        aujourdhui={aujourdhui}
        onChoisir={setDate}
      />
      {erreur && <Message type="erreur" texte={erreur} />}
      <div className="fenetre-actions">
        <button type="button" className="bouton-lien" onClick={onFermer}>
          {t(`${N}.annuler`)}
        </button>
        <button type="button" className="bouton-terminer" disabled={envoi} onClick={terminer}>
          {t(`${N}.confirmer`)}
        </button>
      </div>
    </div>
  );
}
