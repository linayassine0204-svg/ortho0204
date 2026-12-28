"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { t, type ExerciceBibliotheque, type Niveau, type PatientBibliotheque } from "@app/shared";
import { ApercuExercice } from "@/components/bibliotheque/ApercuExercice";
import {
  BibliothequeSelecteur,
  type CategorieFiltre,
} from "@/components/bibliotheque/BibliothequeSelecteur";

const E = "web.exercices";

/** Ouvre / ferme un <dialog> (showModal : focus gardé dedans, Échap pour fermer). */
export function useFenetre(ref: RefObject<HTMLDialogElement | null>, ouvert: boolean) {
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ouvert && !d.open) {
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
    } else if (!ouvert && d.open) {
      if (typeof d.close === "function") d.close();
      else d.removeAttribute("open");
    }
  }, [ref, ouvert]);
}

/**
 * Panneau latéral de la bibliothèque (Préparation, Programme) : le composant
 * <BibliothequeSelecteur> réutilisé tel quel, filtres pré-réglés sur le patient.
 * En-tête fixe avec une croix ; ouvert seulement quand on veut ajouter un exercice.
 */
export function PanneauBibliotheque({
  ouvert,
  onFermer,
  patient,
  exercices,
  categories,
  libelleAjouter,
  onAjouter,
}: {
  ouvert: boolean;
  onFermer: () => void;
  patient: PatientBibliotheque;
  exercices: ExerciceBibliotheque[];
  categories: CategorieFiltre[];
  libelleAjouter: string;
  onAjouter: (exercice: ExerciceBibliotheque, niveau: Niveau) => Promise<boolean>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useFenetre(ref, ouvert);
  return (
    <dialog
      ref={ref}
      className="tiroir-bibliotheque"
      aria-label={t("web.bibliotheque.titreSelection", { prenom: patient.prenom })}
      onClose={onFermer}
    >
      <div className="tiroir-entete">
        <h2>{t(`${E}.panneauTitre`)}</h2>
        <button
          type="button"
          className="bouton-fermer"
          aria-label={t(`${E}.panneauFermer`)}
          title={t(`${E}.panneauFermer`)}
          onClick={onFermer}
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      {ouvert && (
        <BibliothequeSelecteur
          mode="selection"
          patient={patient}
          exercices={exercices}
          categories={categories}
          libelleAjouter={libelleAjouter}
          onAjouter={onAjouter}
        />
      )}
    </dialog>
  );
}

/** Ce que la fenêtre de détail montre pour un exercice. */
export interface DetailExercice {
  /** Identifiant de la ligne (le contenu repart de zéro quand il change). */
  cle: string;
  titre: string;
  consigne: string;
  niveau: Niveau;
  /** Petite ligne au-dessus (ex. « Dans le programme, niveau 2 »). */
  contexte: string;
  exercice: ExerciceBibliotheque | null;
}

/**
 * Détail d'un exercice : à quoi il sert, maquette (fictive) de l'écran de la famille,
 * matériel, durée, et ses 3 niveaux. `action` donne le bouton du bas selon le niveau choisi
 * (ex. « Ajouter au plan (Niv. 2) », « Passer au Niv. 3 ») ou rien.
 */
export function FenetreExercice({
  detail,
  onFermer,
  action,
}: {
  detail: DetailExercice | null;
  onFermer: () => void;
  action: (niveau: Niveau) => { libelle: string; onClick: () => void } | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useFenetre(ref, detail !== null);
  return (
    <dialog
      ref={ref}
      className="fenetre-exercice"
      aria-label={detail ? `${t(`${E}.detailTitre`)} : ${detail.titre}` : t(`${E}.detailTitre`)}
      onClose={onFermer}
    >
      {detail && (
        <ContenuDetail key={detail.cle} detail={detail} onFermer={onFermer} action={action} />
      )}
    </dialog>
  );
}

function ContenuDetail({
  detail,
  onFermer,
  action,
}: {
  detail: DetailExercice;
  onFermer: () => void;
  action: (niveau: Niveau) => { libelle: string; onClick: () => void } | null;
}) {
  const [niveau, setNiveau] = useState<Niveau>(detail.niveau);
  const bouton = action(niveau);
  return (
    <div className="fenetre-contenu">
      <div className="fenetre-entete">
        <p className="discret">{detail.contexte}</p>
        <button
          type="button"
          className="bouton-fermer"
          aria-label={t(`${E}.detailFermer`)}
          title={t(`${E}.detailFermer`)}
          onClick={onFermer}
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      {detail.exercice ? (
        <ApercuExercice
          exercice={detail.exercice}
          niveau={niveau}
          onNiveau={setNiveau}
          nomGroupe={`detail-${detail.cle}`}
          tousLesNiveaux
        />
      ) : (
        <>
          <h3 className="apercu-titre">{detail.titre}</h3>
          <p className="apercu-consigne">{detail.consigne}</p>
        </>
      )}
      {bouton && (
        <div className="fenetre-actions">
          <button type="button" className="bouton-accepter" onClick={bouton.onClick}>
            {bouton.libelle}
          </button>
        </div>
      )}
    </div>
  );
}
