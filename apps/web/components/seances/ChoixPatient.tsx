"use client";

import { useId, useState } from "react";
import { patientCorrespond, t } from "@app/shared";

const R = "web.rendezVous";
const MAX_RESULTATS = 8;

export interface PatientChoix {
  id: string;
  prenom: string;
  nom: string;
}

/**
 * Choix d'un patient en tapant son nom : les patients qui correspondent s'affichent
 * dessous dès la première lettre (flèches + Entrée, ou clic).
 */
export function ChoixPatient({
  patients,
  valeur,
  onChange,
}: {
  patients: PatientChoix[];
  valeur: string;
  onChange: (patientId: string) => void;
}) {
  const id = useId();
  const choisi = patients.find((p) => p.id === valeur);
  const [texte, setTexte] = useState(choisi ? `${choisi.prenom} ${choisi.nom}` : "");
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(0);
  const resultats = patients.filter((p) => patientCorrespond(p, texte)).slice(0, MAX_RESULTATS);

  function choisir(p: PatientChoix) {
    setTexte(`${p.prenom} ${p.nom}`);
    onChange(p.id);
    setOuvert(false);
  }

  function clavier(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOuvert(true);
      setActif((a) => Math.min(a + 1, resultats.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActif((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && ouvert) {
      e.preventDefault();
      const p = resultats[actif];
      if (p) choisir(p);
    } else if (e.key === "Escape" && ouvert) {
      // Ferme la liste, pas la fenêtre.
      e.preventDefault();
      e.stopPropagation();
      setOuvert(false);
    }
  }

  return (
    <div className="choix-patient">
      <label className="champ-compact" htmlFor={`${id}-saisie`}>
        <span>{t(`${R}.patient`)}</span>
      </label>
      <input
        id={`${id}-saisie`}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={ouvert}
        aria-controls={`${id}-liste`}
        aria-activedescendant={
          ouvert && resultats[actif] ? `${id}-${resultats[actif].id}` : undefined
        }
        placeholder={t(`${R}.patientAide`)}
        value={texte}
        onChange={(e) => {
          setTexte(e.currentTarget.value);
          setOuvert(true);
          setActif(0);
          if (valeur) onChange("");
        }}
        onFocus={() => setOuvert(true)}
        onBlur={() => setOuvert(false)}
        onKeyDown={clavier}
      />
      {ouvert && (
        <ul
          id={`${id}-liste`}
          role="listbox"
          className="liste-choix-patient"
          aria-label={t(`${R}.patient`)}
        >
          {resultats.length === 0 ? (
            <li className="aucun-resultat" aria-disabled="true">
              {t(`${R}.aucunPatient`)}
            </li>
          ) : (
            resultats.map((p, i) => (
              <li
                key={p.id}
                id={`${id}-${p.id}`}
                role="option"
                aria-selected={i === actif}
                className={i === actif ? "actif" : ""}
                // mousedown : avant que le champ perde le focus.
                onMouseDown={(e) => {
                  e.preventDefault();
                  choisir(p);
                }}
              >
                {p.prenom} <strong>{p.nom}</strong>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
