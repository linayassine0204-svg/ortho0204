"use client";

import Link from "next/link";
import { useState } from "react";
import { delaiAvant, HEURE_RENDEZ_VOUS_DEFAUT, t } from "@app/shared";
import { dateLongue, heureFr } from "@/lib/format";
import {
  FenetreRendezVous,
  type InfosRendezVous,
  type ModeFenetre,
  type RendezVousVu,
} from "./RendezVous";

const N = "web.prochaineSeance";

/** « dans 3 semaines », « dans 10 jours », « demain », « aujourd'hui ». */
export function libelleDelai(date: string, aujourdhui: string): string {
  const d = delaiAvant(date, aujourdhui);
  return t(`${N}.delai.${d.unite}`, { n: d.n });
}

/** « mardi 5 janvier à 11 h ». */
export function dateHeure(rv: { date: string; heure: string }, aujourdhui: string): string {
  return t(`${N}.dateHeure`, { date: dateLongue(rv.date, aujourdhui), heure: heureFr(rv.heure) });
}

/**
 * Ligne « Prochaine séance » (Programme, Fiche) : le prochain rendez-vous de l'agenda.
 * « Déplacer » ou « Prendre rendez-vous » ouvre la fenêtre du rendez-vous.
 */
export function ProchaineSeance({
  patientId,
  nom,
  infos,
  onChange,
  variante = "programme",
}: {
  patientId: string;
  nom: string;
  infos: InfosRendezVous;
  /** Le jour du prochain rendez-vous a changé (AAAA-MM-JJ ou null). */
  onChange?: (date: string | null) => void;
  variante?: "programme" | "fiche";
}) {
  const { aujourdhui, creneauHabituel } = infos;
  const [prochain, setProchain] = useState<RendezVousVu | null>(infos.prochainRendezVous);
  const [mode, setMode] = useState<ModeFenetre | null>(null);

  const ouvrir = () =>
    setMode(
      prochain
        ? { type: "modifier", rendezVous: prochain, nom }
        : {
            type: "nouveau",
            patientId,
            initial: {
              date: "",
              heure: creneauHabituel.heure ?? HEURE_RENDEZ_VOUS_DEFAUT,
              dureeMinutes: creneauHabituel.dureeMinutes,
            },
          },
    );

  return (
    <div className={`prochaine-seance prochaine-seance-${variante}`}>
      <p className="prochaine-seance-ligne">
        <span aria-hidden="true">📅 </span>
        {prochain ? (
          <>
            {t(`${N}.${variante}.avecDate`)} <strong>{dateHeure(prochain, aujourdhui)}</strong>
            <span className="discret"> · {libelleDelai(prochain.date, aujourdhui)}</span>
          </>
        ) : (
          <span>{t(`${N}.${variante}.sansDate`)}</span>
        )}
        <button type="button" className="bouton-lien bouton-modifier-date" onClick={ouvrir}>
          {prochain ? t(`${N}.deplacer`) : t(`${N}.prendre`)}
        </button>
        <Link
          className="lien-discret"
          href={`/agenda${prochain ? `?semaine=${prochain.date}` : ""}`}
        >
          {t(`${N}.voirAgenda`)}
        </Link>
      </p>
      <FenetreRendezVous
        mode={mode}
        aujourdhui={aujourdhui}
        onFermer={() => setMode(null)}
        onChange={(r) => {
          const avant = prochain?.date ?? null;
          setProchain(r.prochainRendezVous);
          const apres = r.prochainRendezVous?.date ?? null;
          if (avant !== apres) onChange?.(apres);
        }}
      />
    </div>
  );
}
