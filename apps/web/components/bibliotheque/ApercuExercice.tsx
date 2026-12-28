import type { ReactNode } from "react";
import { NIVEAUX, consigneNiveau, t, type ExerciceBibliotheque, type Niveau } from "@app/shared";
import { IconeCategorie } from "./IconeCategorie";

const B = "web.bibliotheque";

/**
 * Aperçu d'un exercice, visible sans ouvrir sa fiche : image ou icône, à quoi il sert,
 * consigne courte, maquette (fictive) de l'écran de la famille, matériel, durée, score,
 * âge, et ses 3 niveaux. UN SEUL composant : bibliothèque, panneau de sélection, fenêtre
 * de détail de la Préparation.
 */
export function ApercuExercice({
  exercice: e,
  niveau,
  onNiveau,
  nomGroupe,
  actionEntete,
  tousLesNiveaux = false,
}: {
  exercice: ExerciceBibliotheque;
  niveau: Niveau;
  onNiveau: (n: Niveau) => void;
  /** Nom (unique) du groupe de boutons radio des niveaux. */
  nomGroupe: string;
  /** Bouton à droite du titre (ex. favori). */
  actionEntete?: ReactNode;
  /** Affiche aussi les consignes des 3 niveaux, l'une sous l'autre. */
  tousLesNiveaux?: boolean;
}) {
  return (
    <>
      <div className="apercu-entete">
        {e.apercuImage?.startsWith("/") ? (
          // eslint-disable-next-line @next/next/no-img-element -- image locale, taille libre
          <img src={e.apercuImage} alt="" className="apercu-image" />
        ) : (
          <IconeCategorie slug={e.categorie.slug} grande />
        )}
        <div>
          <h3 className="apercu-titre">{e.titre}</h3>
          <p className="discret">{e.categorie.nom}</p>
        </div>
        {actionEntete}
      </div>

      {e.aValider && (
        <p className="alerte">
          <strong>{t(`${B}.aValider`)}</strong>
          <br />
          {t(`${B}.aValiderAide`)}
        </p>
      )}

      <p>{e.description}</p>
      <p className="apercu-consigne">« {e.apercuConsigne} »</p>

      <div className="apercu-milieu">
        <MaquetteEcran exercice={e} niveau={niveau} />
        <dl className="apercu-details">
          <dt>{t(`${B}.materiel`)}</dt>
          <dd>{e.materiel.length > 0 ? e.materiel.join(", ") : t(`${B}.aucunMateriel`)}</dd>
          <dt>{t(`${B}.duree`)}</dt>
          <dd>{t(`${B}.minutes`, { minutes: e.dureeMinutes })}</dd>
          <dt>{t(`${B}.score`)}</dt>
          <dd>{e.scoreMax ? t(`${B}.scoreSur`, { max: e.scoreMax }) : t(`${B}.sansScore`)}</dd>
          <dt>{t(`${B}.ageConseille`)}</dt>
          <dd>
            {e.ageMax >= 99
              ? t(`${B}.agesPlus`, { min: e.ageMin })
              : t(`${B}.ages`, { min: e.ageMin, max: e.ageMax })}
          </dd>
        </dl>
      </div>

      <fieldset className="choix-niveau">
        <legend>{t(`${B}.niveaux`)}</legend>
        <div className="onglets-niveau">
          {NIVEAUX.map((n) => (
            <label key={n} className={`onglet-niveau ${niveau === n ? "actif" : ""}`}>
              <input
                type="radio"
                name={nomGroupe}
                value={n}
                checked={niveau === n}
                onChange={() => onNiveau(n)}
              />
              {t(`${B}.niveauCourt`, { niveau: n })}
            </label>
          ))}
        </div>
        <p className="consigne-niveau" aria-live="polite">
          <span className="visuellement-cache">{t(`${B}.consigneNiveau`, { niveau })} : </span>
          {consigneNiveau(e, niveau)}
        </p>
        {tousLesNiveaux && (
          <ol className="tous-niveaux" aria-label={t(`${B}.tousNiveauxListe`)}>
            {NIVEAUX.map((n) => (
              <li key={n} className={niveau === n ? "actif" : undefined}>
                <strong>{t(`${B}.niveauCourt`, { niveau: n })}</strong> {consigneNiveau(e, n)}
              </li>
            ))}
          </ol>
        )}
      </fieldset>
    </>
  );
}

/** Pictogrammes d'illustration par pathologie (maquette fictive). */
const ILLUSTRATIONS: Record<string, string[]> = {
  "langage-ecrit": ["📖", "✏️", "🔤"],
  "langage-oral": ["💬", "🖼️", "🗣️"],
  articulation: ["👄", "🪞", "🔊"],
  begaiement: ["🌬️", "🐢", "🗨️"],
  voix: ["🎵", "🥤", "🎤"],
  deglutition: ["🍎", "🥄", "💧"],
  "cognition-mathematique": ["🔢", "🎲", "🧮"],
};

/**
 * Maquette FICTIVE de l'écran de l'application de la famille pour cet exercice, au niveau
 * choisi : pour se faire une idée. Ce n'est pas le vrai contenu de l'exercice.
 */
export function MaquetteEcran({
  exercice: e,
  niveau,
}: {
  exercice: ExerciceBibliotheque;
  niveau: Niveau;
}) {
  const images = ILLUSTRATIONS[e.categorie.slug] ?? ["⭐", "🙂", "👍"];
  return (
    <figure className="maquette">
      <div
        className="maquette-telephone"
        role="img"
        aria-label={t(`${B}.maquetteAlt`, { titre: e.titre, niveau })}
      >
        <div className="maquette-barre" aria-hidden="true">
          {t(`${B}.maquetteAujourdhui`)}
        </div>
        <div className="maquette-carte" aria-hidden="true">
          <p className="maquette-titre">{e.titre}</p>
          <p className="maquette-niveau">{t(`${B}.niveauCourt`, { niveau })}</p>
          <div className="maquette-images">
            {images.map((im) => (
              <span key={im}>{im}</span>
            ))}
          </div>
          <p className="maquette-consigne">« {consigneNiveau(e, niveau)} »</p>
          <span className="maquette-bouton">{t(`${B}.maquetteFait`)}</span>
        </div>
      </div>
      <figcaption className="discret">{t(`${B}.maquetteLegende`)}</figcaption>
    </figure>
  );
}
