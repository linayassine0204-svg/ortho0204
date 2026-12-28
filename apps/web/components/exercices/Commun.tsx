"use client";

import { NIVEAUX, t, type Niveau } from "@app/shared";

// Petites pièces communes aux listes d'exercices (Préparation, Programme) : même aspect,
// même comportement partout.

const E = "web.exercices";

/** Niveau d'un exercice, en liste compacte. */
export function ChoixNiveau({
  niveau,
  titre,
  onNiveau,
  desactive = false,
}: {
  niveau: Niveau;
  titre: string;
  onNiveau: (n: Niveau) => void;
  desactive?: boolean;
}) {
  return (
    <select
      className="choix-niveau-compact"
      value={niveau}
      disabled={desactive}
      aria-label={`${t(`${E}.niveau`)} : ${titre}`}
      onChange={(e) => onNiveau(Number(e.currentTarget.value) as Niveau)}
    >
      {NIVEAUX.map((n) => (
        <option key={n} value={n}>
          {t("web.bibliotheque.niveauCourt", { niveau: n })}
        </option>
      ))}
    </select>
  );
}

/** Nom de l'exercice : ouvre sa fenêtre de détail. */
export function TitreCliquable({ titre, onDetail }: { titre: string; onDetail: () => void }) {
  return (
    <button
      type="button"
      className="lien-exercice"
      onClick={onDetail}
      aria-label={`${t(`${E}.detailVoir`)} : ${titre}`}
    >
      {titre}
    </button>
  );
}

/** Flèche dessinée (traits), même taille partout. */
export function IconeFleche({ sens }: { sens: "haut" | "bas" }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        d={sens === "haut" ? "M10 16V4M5 9l5-5 5 5" : "M10 4v12M5 11l5 5 5-5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconeCroix() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
      <path
        d="M5 5l10 10M15 5L5 15"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Boutons ↑ ↓ ✕ d'une ligne (discrets ; libellé complet pour les lecteurs d'écran). */
export function ActionsLigne({
  titre,
  premier,
  dernier,
  occupe = false,
  libelleRetirer,
  onDeplacer,
  onRetirer,
}: {
  titre: string;
  premier: boolean;
  dernier: boolean;
  occupe?: boolean;
  libelleRetirer: string;
  onDeplacer: (d: -1 | 1) => void;
  onRetirer: () => void;
}) {
  return (
    <div className="ligne-plan-actions">
      <button
        type="button"
        className="bouton-icone"
        disabled={premier || occupe}
        onClick={() => onDeplacer(-1)}
        aria-label={`${t(`${E}.monter`)} : ${titre}`}
        title={t(`${E}.monter`)}
      >
        <IconeFleche sens="haut" />
      </button>
      <button
        type="button"
        className="bouton-icone"
        disabled={dernier || occupe}
        onClick={() => onDeplacer(1)}
        aria-label={`${t(`${E}.descendre`)} : ${titre}`}
        title={t(`${E}.descendre`)}
      >
        <IconeFleche sens="bas" />
      </button>
      <button
        type="button"
        className="bouton-icone bouton-retirer"
        disabled={occupe}
        onClick={onRetirer}
        aria-label={`${libelleRetirer} : ${titre}`}
        title={libelleRetirer}
      >
        <IconeCroix />
      </button>
    </div>
  );
}
