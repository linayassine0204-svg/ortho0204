"use client";

import { useRef, useState } from "react";
import { HEURE_RENDEZ_VOUS_DEFAUT, t } from "@app/shared";
import { useFenetre } from "@/components/exercices/Fenetres";
import { Message } from "@/components/Message";
import { envoyerJson } from "@/lib/client/api";
import { dateHeure } from "./ProchaineSeance";
import { ChampsCreneau, dureeValide, type CreneauSaisi, type InfosRendezVous } from "./RendezVous";

const N = "web.prochaineSeance.fin";

/**
 * Fenêtre « Terminer la séance » : on prend le prochain rendez-vous (ajouté à l'agenda,
 * fin du programme à la maison), puis on termine. La séance est enregistrée dans la Fiche.
 * Si un rendez-vous est déjà pris, on le rappelle simplement.
 */
export function FenetreFinSeance({
  ouvert,
  urlTerminer,
  infos,
  onFermer,
  onTerminee,
}: {
  ouvert: boolean;
  /** POST …/seances/:seanceId/terminer */
  urlTerminer: string;
  infos: InfosRendezVous;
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
          infos={infos}
          onFermer={onFermer}
          onTerminee={onTerminee}
        />
      )}
    </dialog>
  );
}

function ContenuFin({
  urlTerminer,
  infos,
  onFermer,
  onTerminee,
}: {
  urlTerminer: string;
  infos: InfosRendezVous;
  onFermer: () => void;
  onTerminee: () => Promise<void> | void;
}) {
  const { prochainRendezVous: deja, aujourdhui, creneauHabituel } = infos;
  const [sansDate, setSansDate] = useState(false);
  const [creneau, setCreneau] = useState<CreneauSaisi>({
    date: "",
    heure: creneauHabituel.heure ?? HEURE_RENDEZ_VOUS_DEFAUT,
    dureeMinutes: creneauHabituel.dureeMinutes,
  });
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const avecRendezVous = !deja && !sansDate && creneau.date !== "";

  async function terminer() {
    setEnvoi(true);
    const r = await envoyerJson(urlTerminer, avecRendezVous ? { rendezVous: creneau } : {});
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
      {deja ? (
        <p className="deja-pris">
          <span aria-hidden="true">📅 </span>
          {t(`${N}.dejaPris`)} <strong>{dateHeure(deja, aujourdhui)}</strong>
        </p>
      ) : (
        <>
          <h3 className="question-fin">{t(`${N}.question`)}</h3>
          <p className="aide">{t(`${N}.questionAide`)}</p>
          {!sansDate && (
            <ChampsCreneau
              id="fin-seance"
              valeur={creneau}
              aujourdhui={aujourdhui}
              onChange={setCreneau}
              rapides
            />
          )}
          <label className="case-sans-date">
            <input
              type="checkbox"
              checked={sansDate}
              onChange={(e) => setSansDate(e.currentTarget.checked)}
            />
            {t("web.prochaineSeance.sansDate")}
          </label>
        </>
      )}
      {erreur && <Message type="erreur" texte={erreur} />}
      <div className="fenetre-actions">
        <button type="button" className="bouton-lien" onClick={onFermer}>
          {t(`${N}.annuler`)}
        </button>
        <button
          type="button"
          className="bouton-terminer"
          disabled={
            envoi ||
            (!deja && !sansDate && (creneau.date === "" || !dureeValide(creneau.dureeMinutes)))
          }
          onClick={terminer}
        >
          {t(`${N}.confirmer`)}
        </button>
      </div>
    </div>
  );
}
