"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { choixProchaineSeance, DUREES_RENDEZ_VOUS, ecrireDuree, lireDuree, t } from "@app/shared";
import { useFenetre } from "@/components/exercices/Fenetres";
import { Message } from "@/components/Message";
import { envoyerJson } from "@/lib/client/api";
import { dateCourte } from "@/lib/format";
import { ChoixPatient } from "./ChoixPatient";

const R = "web.rendezVous";
const N = "web.prochaineSeance";

/** Rendez-vous tel que l'API le renvoie (heure de Paris). */
export interface RendezVousVu {
  id: string;
  patientId: string;
  date: string;
  heure: string;
  dureeMinutes: number;
}

export interface CreneauSaisi {
  date: string;
  heure: string;
  dureeMinutes: number;
}

/** Prochain rendez-vous, créneau habituel du patient et date du jour (écrans du dossier). */
export interface InfosRendezVous {
  prochainRendezVous: RendezVousVu | null;
  creneauHabituel: { heure: string | null; dureeMinutes: number };
  aujourdhui: string;
}

/**
 * Jour, heure et durée d'un rendez-vous. Avec `rapides`, le jour se choisit d'abord
 * parmi « dans 1 semaine / 2 semaines / 1 mois » (fin de séance).
 */
export function ChampsCreneau({
  id,
  valeur,
  aujourdhui,
  onChange,
  rapides = false,
}: {
  id: string;
  valeur: CreneauSaisi;
  aujourdhui: string;
  onChange: (c: CreneauSaisi) => void;
  rapides?: boolean;
}) {
  const choix = choixProchaineSeance(aujourdhui);
  return (
    <div className="champs-creneau">
      {rapides && (
        <div className="choix-date-seance" role="group" aria-label={t(`${R}.date`)}>
          {choix.map((c) => (
            <button
              key={c.cle}
              type="button"
              className={`puce-choix ${valeur.date === c.date ? "actif" : ""}`}
              aria-pressed={valeur.date === c.date}
              onClick={() => onChange({ ...valeur, date: c.date })}
            >
              {t(`${N}.choix.${c.cle}`)} <span className="puce-date">{dateCourte(c.date)}</span>
            </button>
          ))}
        </div>
      )}
      <div className="ligne-creneau">
        <label className="champ-compact">
          <span>{rapides ? t(`${N}.autre`) : t(`${R}.date`)}</span>
          <input
            id={`${id}-date`}
            type="date"
            required
            min={aujourdhui}
            value={valeur.date}
            onChange={(e) => onChange({ ...valeur, date: e.currentTarget.value })}
          />
        </label>
        <label className="champ-compact">
          <span>{t(`${R}.heure`)}</span>
          <input
            id={`${id}-heure`}
            type="time"
            required
            step={900}
            min="07:00"
            max="20:45"
            value={valeur.heure}
            onChange={(e) => onChange({ ...valeur, heure: e.currentTarget.value })}
          />
        </label>
        <ChampDuree
          id={`${id}-duree`}
          minutes={valeur.dureeMinutes}
          onChange={(dureeMinutes) => onChange({ ...valeur, dureeMinutes })}
        />
      </div>
    </div>
  );
}

/** Durée valide : 15 min à 3 h. */
export const dureeValide = (minutes: number) => minutes >= 15 && minutes <= 180;

/**
 * Durée saisie au clavier (« 45 min », « 1 h 30 », « 1h10 ») ; raccourcis 30 min,
 * 45 min, 1 h. Une saisie illisible donne 0 (refusée à l'envoi).
 */
function ChampDuree({
  id,
  minutes,
  onChange,
}: {
  id: string;
  minutes: number;
  onChange: (minutes: number) => void;
}) {
  const [texte, setTexte] = useState(minutes ? ecrireDuree(minutes) : "");
  const invalide = texte.trim() !== "" && !dureeValide(lireDuree(texte) ?? 0);
  const choisir = (m: number) => {
    setTexte(ecrireDuree(m));
    onChange(m);
  };
  return (
    <div className="champ-compact">
      <label htmlFor={id}>{t(`${R}.duree`)}</label>
      <div className="champ-duree">
        <input
          id={id}
          type="text"
          inputMode="text"
          autoComplete="off"
          required
          placeholder={t(`${R}.dureeAide`)}
          aria-invalid={invalide}
          aria-describedby={invalide ? `${id}-erreur` : undefined}
          value={texte}
          onChange={(e) => {
            setTexte(e.currentTarget.value);
            onChange(lireDuree(e.currentTarget.value) ?? 0);
          }}
          onBlur={() => {
            const m = lireDuree(texte);
            if (m && dureeValide(m)) setTexte(ecrireDuree(m));
          }}
        />
        {DUREES_RENDEZ_VOUS.map((d) => (
          <button
            key={d}
            type="button"
            className={`puce-duree ${minutes === d ? "actif" : ""}`}
            aria-pressed={minutes === d}
            aria-label={t(`${R}.dureeRapide`, { duree: ecrireDuree(d) })}
            onClick={() => choisir(d)}
          >
            {ecrireDuree(d)}
          </button>
        ))}
      </div>
      {invalide && (
        <p id={`${id}-erreur`} className="erreur-champ">
          {t(`${R}.dureeInvalide`)}
        </p>
      )}
    </div>
  );
}

/** Ce que renvoie l'API après un changement : le rendez-vous et le prochain du patient. */
export interface ApresChangement {
  rendezVous: RendezVousVu | null;
  prochainRendezVous: RendezVousVu | null;
}

export type ModeFenetre =
  | {
      type: "nouveau";
      initial: CreneauSaisi;
      /** Patient déjà connu (dossier) ; sinon, liste où le choisir (agenda). */
      patientId?: string;
      patients?: { id: string; prenom: string; nom: string }[];
    }
  | { type: "modifier"; rendezVous: RendezVousVu; nom: string; liens?: boolean };

/** Fenêtre pour prendre, déplacer ou supprimer un rendez-vous. */
export function FenetreRendezVous({
  mode,
  aujourdhui,
  onFermer,
  onChange,
}: {
  mode: ModeFenetre | null;
  aujourdhui: string;
  onFermer: () => void;
  onChange: (r: ApresChangement) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useFenetre(ref, mode !== null);
  const titre = mode?.type === "modifier" ? t(`${R}.de`, { nom: mode.nom }) : t(`${R}.nouveau`);
  return (
    <dialog ref={ref} className="fenetre-rendez-vous" aria-label={titre} onClose={onFermer}>
      {mode && (
        <ContenuRendezVous
          key={mode.type === "modifier" ? mode.rendezVous.id : "nouveau"}
          mode={mode}
          titre={titre}
          aujourdhui={aujourdhui}
          onFermer={onFermer}
          onChange={onChange}
        />
      )}
    </dialog>
  );
}

function ContenuRendezVous({
  mode,
  titre,
  aujourdhui,
  onFermer,
  onChange,
}: {
  mode: ModeFenetre;
  titre: string;
  aujourdhui: string;
  onFermer: () => void;
  onChange: (r: ApresChangement) => void;
}) {
  const [creneau, setCreneau] = useState<CreneauSaisi>(
    mode.type === "modifier"
      ? {
          date: mode.rendezVous.date,
          heure: mode.rendezVous.heure,
          dureeMinutes: mode.rendezVous.dureeMinutes,
        }
      : mode.initial,
  );
  const [patientId, setPatientId] = useState(mode.type === "nouveau" ? (mode.patientId ?? "") : "");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [suppression, setSuppression] = useState(false);

  async function appeler(url: string, corps: unknown, methode: "POST" | "PATCH" | "DELETE") {
    setEnvoi(true);
    const r = await envoyerJson<{
      rendezVous?: RendezVousVu;
      prochainRendezVous: RendezVousVu | null;
    }>(url, corps, methode);
    setEnvoi(false);
    if (!r.ok) {
      setErreur(r.message);
      return;
    }
    onChange({
      rendezVous: r.donnees.rendezVous ?? null,
      prochainRendezVous: r.donnees.prochainRendezVous,
    });
    onFermer();
  }

  function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (mode.type === "nouveau" && !patientId) {
      setErreur(t(`${R}.patientManquant`));
      return;
    }
    if (!dureeValide(creneau.dureeMinutes)) {
      setErreur(t(`${R}.dureeInvalide`));
      return;
    }
    if (mode.type === "modifier") {
      void appeler(`/api/rendez-vous/${encodeURIComponent(mode.rendezVous.id)}`, creneau, "PATCH");
    } else {
      void appeler("/api/rendez-vous", { patientId, ...creneau }, "POST");
    }
  }

  return (
    <form className="fenetre-contenu" onSubmit={enregistrer}>
      <div className="fenetre-entete">
        <h2>{titre}</h2>
        <button
          type="button"
          className="bouton-fermer"
          aria-label={t(`${R}.annuler`)}
          title={t(`${R}.annuler`)}
          onClick={onFermer}
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      {mode.type === "nouveau" && mode.patients && (
        <ChoixPatient patients={mode.patients} valeur={patientId} onChange={setPatientId} />
      )}
      <ChampsCreneau
        id="rendez-vous"
        valeur={creneau}
        aujourdhui={aujourdhui}
        onChange={setCreneau}
      />
      {mode.type === "modifier" && mode.liens && (
        <p className="liens-rendez-vous">
          <Link href={`/patients/${mode.rendezVous.patientId}/fiche`}>
            {t(`${R}.ouvrirDossier`)}
          </Link>
          <Link href={`/patients/${mode.rendezVous.patientId}/preparation`}>
            {t(`${R}.preparer`)}
          </Link>
        </p>
      )}
      {erreur && <Message type="erreur" texte={erreur} />}
      <div className="fenetre-actions">
        {mode.type === "modifier" &&
          (suppression ? (
            <span className="confirmer-suppression">
              {t(`${R}.questionSuppression`)}
              <button
                type="button"
                className="bouton-danger"
                disabled={envoi}
                onClick={() =>
                  void appeler(
                    `/api/rendez-vous/${encodeURIComponent(mode.rendezVous.id)}`,
                    undefined,
                    "DELETE",
                  )
                }
              >
                {t(`${R}.confirmerSuppression`)}
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="bouton-lien bouton-supprimer-rdv"
              onClick={() => setSuppression(true)}
            >
              {t(`${R}.supprimer`)}
            </button>
          ))}
        <span className="espace" />
        <button type="button" className="bouton-lien" onClick={onFermer}>
          {t(`${R}.annuler`)}
        </button>
        <button type="submit" className="bouton-compact" disabled={envoi}>
          {mode.type === "modifier" ? t(`${R}.enregistrer`) : t(`${R}.prendre`)}
        </button>
      </div>
    </form>
  );
}
