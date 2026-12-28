"use client";

import { useState } from "react";
import { choixProchaineSeance, delaiAvant, t } from "@app/shared";
import { Message } from "@/components/Message";
import { envoyerJson } from "@/lib/client/api";
import { dateCourte, dateLongue } from "@/lib/format";

const N = "web.prochaineSeance";

/** « dans 3 semaines », « dans 10 jours », « demain ». */
export function libelleDelai(date: string, aujourdhui: string): string {
  const d = delaiAvant(date, aujourdhui);
  return t(`${N}.delai.${d.unite}`, { n: d.n });
}

/**
 * Choix de la date : 3 choix rapides (1 semaine, 2 semaines, 1 mois), une autre date,
 * ou « sans date ». Ne fait aucun appel : renvoie le choix (AAAA-MM-JJ ou null).
 */
export function ChoixDateSeance({
  id,
  valeur,
  aujourdhui,
  onChoisir,
  avecSansDate = true,
}: {
  id: string;
  valeur: string | null;
  aujourdhui: string;
  onChoisir: (date: string | null) => void;
  avecSansDate?: boolean;
}) {
  const choix = choixProchaineSeance(aujourdhui);
  const rapide = choix.some((c) => c.date === valeur);
  return (
    <div className="choix-date-seance" role="group" aria-label={t(`${N}.titre`)}>
      {choix.map((c) => (
        <button
          key={c.cle}
          type="button"
          className={`puce-choix ${valeur === c.date ? "actif" : ""}`}
          aria-pressed={valeur === c.date}
          onClick={() => onChoisir(c.date)}
        >
          {t(`${N}.choix.${c.cle}`)} <span className="puce-date">{dateCourte(c.date)}</span>
        </button>
      ))}
      <label className={`puce-choix puce-autre ${valeur && !rapide ? "actif" : ""}`}>
        <span>{t(`${N}.autre`)}</span>
        <input
          id={id}
          type="date"
          min={choix[0] ? aujourdhuiPlusUn(aujourdhui) : undefined}
          value={valeur && !rapide ? valeur : ""}
          onChange={(e) => {
            if (e.currentTarget.value) onChoisir(e.currentTarget.value);
          }}
        />
      </label>
      {avecSansDate && (
        <button
          type="button"
          className={`puce-choix ${valeur === null ? "actif" : ""}`}
          aria-pressed={valeur === null}
          onClick={() => onChoisir(null)}
        >
          {t(`${N}.sansDate`)}
        </button>
      )}
    </div>
  );
}

function aujourdhuiPlusUn(aujourdhui: string): string {
  const d = new Date(`${aujourdhui}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Ligne « Prochaine séance » (Programme, Fiche) : la date en clair et le délai ;
 * « Modifier » ouvre le choix sous la ligne, enregistré tout de suite (PUT).
 */
export function ProchaineSeance({
  patientId,
  initial,
  aujourdhui,
  onChange,
  variante = "programme",
}: {
  patientId: string;
  initial: string | null;
  aujourdhui: string;
  onChange?: (date: string | null) => void;
  variante?: "programme" | "fiche";
}) {
  const [date, setDate] = useState(initial);
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const aVenir = date !== null && date > aujourdhui;

  async function choisir(nouvelle: string | null) {
    const r = await envoyerJson<{ date: string | null }>(
      `/api/patients/${encodeURIComponent(patientId)}/prochaine-seance`,
      { date: nouvelle },
      "PUT",
    );
    if (!r.ok) {
      setErreur(r.message);
      return;
    }
    setErreur(null);
    setDate(nouvelle);
    setOuvert(false);
    onChange?.(nouvelle);
  }

  return (
    <div className={`prochaine-seance prochaine-seance-${variante}`}>
      <p className="prochaine-seance-ligne">
        <span aria-hidden="true">📅 </span>
        {aVenir ? (
          <>
            {t(`${N}.${variante}.avecDate`)} <strong>{dateLongue(date, aujourdhui)}</strong>
            <span className="discret"> · {libelleDelai(date, aujourdhui)}</span>
          </>
        ) : (
          <span>{t(`${N}.${variante}.sansDate`)}</span>
        )}
        <button
          type="button"
          className="bouton-lien bouton-modifier-date"
          aria-expanded={ouvert}
          onClick={() => setOuvert((o) => !o)}
        >
          {aVenir ? t(`${N}.modifier`) : t(`${N}.fixer`)}
        </button>
      </p>
      {ouvert && (
        <ChoixDateSeance
          id={`prochaine-${variante}-${patientId}`}
          valeur={aVenir ? date : null}
          aujourdhui={aujourdhui}
          onChoisir={(d) => void choisir(d)}
        />
      )}
      {erreur && <Message type="erreur" texte={erreur} />}
    </div>
  );
}
