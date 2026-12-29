"use client";

import { useState } from "react";
import {
  ajouterJours,
  HEURE_RENDEZ_VOUS_DEFAUT,
  heureDe,
  minutesDe,
  plageGrille,
  t,
} from "@app/shared";
import { Message } from "@/components/Message";
import {
  FenetreRendezVous,
  type ApresChangement,
  type ModeFenetre,
} from "@/components/seances/RendezVous";
import { dateLongue, heureFr } from "@/lib/format";

const A = "web.agenda";
/** Hauteur d'une demi-heure dans la grille (rem). */
const DEMI_HEURE_REM = 1.6;

export interface RendezVousAgenda {
  id: string;
  patientId: string;
  date: string;
  heure: string;
  dureeMinutes: number;
  prenom: string;
  nom: string;
}

export interface DonneesAgenda {
  lundi: string;
  jours: string[];
  aujourdhui: string;
  rendezVous: RendezVousAgenda[];
  patients: { id: string; prenom: string; nom: string }[];
}

/** « 28 décembre » (année si elle diffère d'aujourd'hui). */
const jourMois = (iso: string, aujourdhui: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    ...(iso.slice(0, 4) === aujourdhui.slice(0, 4) ? {} : { year: "numeric" }),
  });

const jourCourt = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
  });

/**
 * Semaine de l'orthophoniste : une colonne par jour, une ligne par demi-heure.
 * Clic sur un créneau libre : nouveau rendez-vous à cette heure ; clic sur un
 * rendez-vous : le déplacer ou le supprimer.
 */
export function Agenda({ initial }: { initial: DonneesAgenda }) {
  const [agenda, setAgenda] = useState(initial);
  const [mode, setMode] = useState<ModeFenetre | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const { lundi, jours, aujourdhui, rendezVous, patients } = agenda;
  const plage = plageGrille(rendezVous);
  const creneaux = Array.from(
    { length: (plage.fin - plage.debut) / 30 },
    (_, i) => plage.debut + i * 30,
  );

  async function charger(semaine: string) {
    try {
      const r = await fetch(`/api/agenda?semaine=${semaine}`, { credentials: "same-origin" });
      if (!r.ok) throw new Error();
      setAgenda((await r.json()) as DonneesAgenda);
      setErreur(null);
      window.history.replaceState(null, "", `/agenda?semaine=${semaine}`);
    } catch {
      setErreur(t("erreurs.inconnue"));
    }
  }

  const apresChangement = (_: ApresChangement) => void charger(lundi);

  const nouveau = (date = "", heure = HEURE_RENDEZ_VOUS_DEFAUT) =>
    setMode({ type: "nouveau", patients, initial: { date, heure, dureeMinutes: 30 } });

  return (
    <div className="agenda">
      <div className="agenda-barre">
        <div className="agenda-navigation">
          <button
            type="button"
            className="bouton-icone"
            aria-label={t(`${A}.precedente`)}
            title={t(`${A}.precedente`)}
            onClick={() => void charger(ajouterJours(lundi, -7))}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <button
            type="button"
            className="bouton-compact bouton-secondaire"
            onClick={() => void charger(aujourdhui)}
          >
            {t(`${A}.aujourdhui`)}
          </button>
          <button
            type="button"
            className="bouton-icone"
            aria-label={t(`${A}.suivante`)}
            title={t(`${A}.suivante`)}
            onClick={() => void charger(ajouterJours(lundi, 7))}
          >
            <span aria-hidden="true">›</span>
          </button>
          <h2 className="agenda-semaine">
            {t(`${A}.semaine`, {
              debut: jourMois(lundi, aujourdhui),
              fin: jourMois(ajouterJours(lundi, 6), aujourdhui),
            })}
          </h2>
        </div>
        <span className="discret">
          {rendezVous.length > 0 ? t(`${A}.total`, { n: rendezVous.length }) : t(`${A}.aucun`)}
        </span>
        <button type="button" className="bouton-compact" onClick={() => nouveau()}>
          + {t(`${A}.nouveau`)}
        </button>
      </div>
      <p className="aide">{t(`${A}.aide`)}</p>
      {erreur && <Message type="erreur" texte={erreur} />}

      <div className="agenda-grille" style={{ ["--demi-heure" as string]: `${DEMI_HEURE_REM}rem` }}>
        <div className="agenda-heures" aria-hidden="true">
          <div className="agenda-entete-jour" />
          {creneaux.map((m) => (
            <div key={m} className="agenda-heure">
              {m % 60 === 0 ? heureFr(heureDe(m)) : ""}
            </div>
          ))}
        </div>
        {jours.map((jour) => {
          const duJour = rendezVous.filter((r) => r.date === jour);
          const passe = jour < aujourdhui;
          return (
            <section
              key={jour}
              className={`agenda-jour ${jour === aujourdhui ? "aujourdhui" : ""} ${passe ? "passe" : ""}`}
              aria-label={dateLongue(jour, aujourdhui)}
            >
              <h3 className="agenda-entete-jour">{jourCourt(jour)}</h3>
              <div className="agenda-colonne">
                {creneaux.map((m) =>
                  passe ? (
                    <div key={m} className={`agenda-creneau ${m % 60 === 0 ? "pleine" : ""}`} />
                  ) : (
                    <button
                      key={m}
                      type="button"
                      className={`agenda-creneau ${m % 60 === 0 ? "pleine" : ""}`}
                      aria-label={t(`${A}.creneauLibre`, {
                        jour: dateLongue(jour, aujourdhui),
                        heure: heureFr(heureDe(m)),
                      })}
                      onClick={() => nouveau(jour, heureDe(m))}
                    />
                  ),
                )}
                {duJour.map((r) => {
                  const nom = `${r.prenom} ${r.nom}`;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className="agenda-rendez-vous"
                      style={{
                        top: `calc(var(--demi-heure) * ${(minutesDe(r.heure) - plage.debut) / 30})`,
                        height: `calc(var(--demi-heure) * ${r.dureeMinutes / 30} - 2px)`,
                      }}
                      aria-label={`${heureFr(r.heure)} : ${nom}`}
                      onClick={() => setMode({ type: "modifier", rendezVous: r, nom, liens: true })}
                    >
                      <span className="rdv-heure">{heureFr(r.heure)}</span>{" "}
                      <span className="rdv-nom">{nom}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <FenetreRendezVous
        mode={mode}
        aujourdhui={aujourdhui}
        onFermer={() => setMode(null)}
        onChange={apresChangement}
      />
    </div>
  );
}
