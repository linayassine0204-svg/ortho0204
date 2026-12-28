"use client";

import { useState } from "react";
import { t } from "@app/shared";
import { Dictee, useDicteePossible } from "./Dictee";

/**
 * Zone de texte avec micro (*) pour les textes que l'on rédige (notes, bilans, mot pour la
 * famille, conseils). Les champs courts (matériel, nom, téléphone…) n'en ont pas : on les tape.
 * Contrôlée (value + onChange) ou libre (defaultValue + name, pour un <form>).
 */
export function ChampDicte({
  id,
  libelle,
  libelleCache = false,
  value,
  defaultValue,
  onChange,
  name,
  rows,
  maxLength,
  placeholder,
  required,
}: {
  id: string;
  libelle: string;
  /** Libellé lu par les lecteurs d'écran seulement (le titre est déjà affiché à côté). */
  libelleCache?: boolean;
  value?: string;
  defaultValue?: string;
  onChange?: (texte: string) => void;
  name?: string;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  required?: boolean;
}) {
  const [libre, setLibre] = useState(defaultValue ?? "");
  const controle = value !== undefined;
  const texte = controle ? value : libre;
  const changer = (v: string) => {
    if (!controle) setLibre(v);
    onChange?.(v);
  };
  const ajouterDicte = (dicte: string) => changer(texte ? `${texte} ${dicte}` : dicte);

  return (
    <div className="champ champ-dicte">
      <div className={`champ-dicte-entete ${libelleCache ? "seul" : ""}`}>
        <label htmlFor={id} className={libelleCache ? "visuellement-cache" : undefined}>
          {libelle}
        </label>
        <Dictee libelle={libelle} onTexte={ajouterDicte} />
      </div>
      <textarea
        id={id}
        name={name}
        rows={rows}
        maxLength={maxLength}
        value={texte}
        placeholder={placeholder}
        required={required}
        onChange={(e) => changer(e.currentTarget.value)}
      />
    </div>
  );
}

/**
 * Note « * La voix est reconnue sur cet ordinateur… », une fois sous les champs avec micro
 * (ou « dictée indisponible » si le navigateur ne la fait pas sur place). Rien côté serveur.
 */
export function NoteDictee() {
  const possible = useDicteePossible();
  if (possible === null) return null;
  return (
    <p className="note-dictee">
      {possible ? (
        <>
          <span aria-hidden="true">* </span>
          {t("web.dictee.locale")}
        </>
      ) : (
        t("web.dictee.indisponible")
      )}
    </p>
  );
}
