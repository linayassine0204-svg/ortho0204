"use client";

import { useState } from "react";
import {
  JOURS,
  rythme,
  t,
  type ElementEnvoye,
  type ExerciceBibliotheque,
  type Jour,
  type PatientBibliotheque,
} from "@app/shared";
import type { CategorieFiltre } from "@/components/bibliotheque/BibliothequeSelecteur";
import { IconeCategorie } from "@/components/bibliotheque/IconeCategorie";
import { ChampDicte, NoteDictee } from "@/components/dictee/ChampDicte";
import { ActionsLigne, ChoixNiveau, TitreCliquable } from "@/components/exercices/Commun";
import { FenetreExercice, PanneauBibliotheque } from "@/components/exercices/Fenetres";
import { Message } from "@/components/Message";
import { useProgramme, type EtatProgramme } from "./useProgramme";
import { dateFr } from "@/lib/format";

export type { EtatProgramme } from "./useProgramme";

const G = "web.programme";

/**
 * Écran Programme à la maison, sur le même modèle que la Préparation :
 * une liste compacte et ordonnée (niveau, rythme, ↑ ↓ ✕), le détail d'un exercice en
 * cliquant sur son nom, la bibliothèque dans un panneau latéral (même composant
 * <BibliothequeSelecteur>), et l'envoi à la famille dans une barre toujours visible.
 */
export function EditeurProgramme({
  patient,
  initial,
  exercices,
  categories,
}: {
  patient: PatientBibliotheque;
  initial: EtatProgramme;
  exercices: ExerciceBibliotheque[];
  categories: CategorieFiltre[];
}) {
  const programme = useProgramme(patient.id, initial);
  const { elements, ajouter, modifier, deplacer, retirer } = programme;
  const [bibliotheque, setBibliotheque] = useState(false);
  const [detail, setDetail] = useState<ElementEnvoye | null>(null);
  /** Lignes dont les réglages (rythme, jours, mot) sont ouverts. */
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  const basculer = (id: string) =>
    setOuverts((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const seancesSemaine = elements.reduce((n, e) => n + rythme(e.foisParSemaine, e.jours), 0);

  return (
    <div className="programme-ecran">
      <section className="plan-seance" aria-labelledby="titre-programme">
        <div className="entete-plan">
          <h2 id="titre-programme">{t(`${G}.actuel`)}</h2>
          {elements.length > 0 && (
            <span className="discret">
              {t(elements.length > 1 ? `${G}.resume` : `${G}.resumeUn`, {
                n: elements.length,
                fois: seancesSemaine,
              })}
            </span>
          )}
        </div>

        {elements.length === 0 ? (
          <p className="plan-vide">{t(`${G}.vide`)}</p>
        ) : (
          <ol className="liste-plan" aria-label={t(`${G}.actuel`)}>
            {elements.map((el, i) => (
              <LigneProgramme
                key={el.elementId}
                el={el}
                numero={i + 1}
                premier={i === 0}
                dernier={i === elements.length - 1}
                ouvert={ouverts.has(el.elementId)}
                onBasculer={() => basculer(el.elementId)}
                onDetail={() => setDetail(el)}
                onModifier={(champs) => modifier(el, champs)}
                onDeplacer={(d) => deplacer(i, d)}
                onRetirer={() => retirer(el)}
              />
            ))}
          </ol>
        )}
        <button type="button" className="bouton-ajouter-plan" onClick={() => setBibliotheque(true)}>
          + {t("web.exercices.ajouterBibliotheque")}
        </button>
        {ouverts.size > 0 && <NoteDictee />}
      </section>

      <BarreEnvoi programme={programme} destinataires={initial.destinataires} />

      <FenetreExercice
        detail={
          detail && {
            cle: detail.elementId,
            titre: detail.titre,
            consigne: detail.consigne,
            niveau: detail.niveau,
            contexte: t(`${G}.dansLeProgramme`, { niveau: detail.niveau }),
            exercice: exercices.find((e) => e.id === detail.exerciceId) ?? null,
          }
        }
        onFermer={() => setDetail(null)}
        action={(niveau) =>
          detail && niveau !== detail.niveau
            ? {
                libelle: t("web.exercices.changerNiveau", {
                  niveau: t("web.bibliotheque.niveauCourt", { niveau }),
                }),
                onClick: async () => {
                  if (await modifier(detail, { niveau })) setDetail(null);
                },
              }
            : null
        }
      />

      <PanneauBibliotheque
        ouvert={bibliotheque}
        onFermer={() => setBibliotheque(false)}
        patient={patient}
        exercices={exercices}
        categories={categories}
        libelleAjouter={t(`${G}.ajouter`)}
        onAjouter={ajouter}
      />
    </div>
  );
}

/** Rythme en clair : « Lun · Mer · Ven » si des jours sont fixés, sinon « 3 fois / sem. ». */
function libelleRythme(el: ElementEnvoye) {
  return el.jours.length > 0
    ? el.jours.map((j) => t(`${G}.joursCourts.${j}`)).join(" · ")
    : t(`${G}.foisSemaine`, { n: el.foisParSemaine });
}

/**
 * Une ligne du programme : numéro, exercice (nom cliquable → détail), niveau, rythme
 * (clic : réglages en dessous — fois par semaine, jours, mot pour la famille), ↑ ↓ ✕.
 */
function LigneProgramme({
  el,
  numero,
  premier,
  dernier,
  ouvert,
  onBasculer,
  onDetail,
  onModifier,
  onDeplacer,
  onRetirer,
}: {
  el: ElementEnvoye;
  numero: number;
  premier: boolean;
  dernier: boolean;
  ouvert: boolean;
  onBasculer: () => void;
  onDetail: () => void;
  onModifier: (champs: Partial<ElementEnvoye>) => Promise<boolean>;
  onDeplacer: (decalage: -1 | 1) => void;
  onRetirer: () => void;
}) {
  const idReglages = `reglages-${el.elementId}`;
  return (
    <li className={`ligne-plan ligne-programme ${ouvert ? "ouverte" : ""}`} aria-label={el.titre}>
      <span className="numero-plan" aria-hidden="true">
        {numero}
      </span>
      <IconeCategorie slug={el.categorie.slug} />
      <div className="ligne-plan-texte">
        <TitreCliquable titre={el.titre} onDetail={onDetail} />
        <span className="discret ligne-consigne">
          {el.motFamille ? `💬 ${el.motFamille}` : el.consigne}
        </span>
      </div>
      <ChoixNiveau
        niveau={el.niveau}
        titre={el.titre}
        onNiveau={(niveau) => void onModifier({ niveau })}
      />
      <button
        type="button"
        className="bouton-rythme"
        aria-expanded={ouvert}
        aria-controls={idReglages}
        aria-label={`${t(`${G}.reglages`)} : ${el.titre} (${libelleRythme(el)})`}
        onClick={onBasculer}
      >
        <span>{libelleRythme(el)}</span>
        <span aria-hidden="true" className="chevron">
          {ouvert ? "▴" : "▾"}
        </span>
      </button>
      <ActionsLigne
        titre={el.titre}
        premier={premier}
        dernier={dernier}
        libelleRetirer={t(`${G}.retirer`)}
        onDeplacer={onDeplacer}
        onRetirer={onRetirer}
      />
      {ouvert && <Reglages id={idReglages} el={el} onModifier={onModifier} />}
    </li>
  );
}

/** Réglages d'un exercice : fois par semaine ou jours fixes, mot pour la famille. */
function Reglages({
  id,
  el,
  onModifier,
}: {
  id: string;
  el: ElementEnvoye;
  onModifier: (champs: Partial<ElementEnvoye>) => Promise<boolean>;
}) {
  const [mot, setMot] = useState(el.motFamille ?? "");
  const [motOk, setMotOk] = useState(false);
  const basculerJour = (jour: Jour) => {
    const jours = el.jours.includes(jour)
      ? el.jours.filter((j) => j !== jour)
      : [...el.jours, jour];
    void onModifier({ jours });
  };
  return (
    <div className="reglages-programme" id={id}>
      <div className="reglages-rythme">
        <fieldset className="jours">
          <legend>{t(`${G}.jours`)}</legend>
          {JOURS.map((jour) => (
            <label key={jour} className={`case-jour ${el.jours.includes(jour) ? "actif" : ""}`}>
              <input
                type="checkbox"
                checked={el.jours.includes(jour)}
                onChange={() => basculerJour(jour)}
                aria-label={t(`${G}.joursLongs.${jour}`)}
              />
              <span aria-hidden="true">{t(`${G}.joursCourts.${jour}`)}</span>
            </label>
          ))}
        </fieldset>
        <label className="champ champ-court">
          <span>{t(`${G}.fois`)}</span>
          <select
            value={el.foisParSemaine}
            disabled={el.jours.length > 0}
            onChange={(e) => void onModifier({ foisParSemaine: Number(e.currentTarget.value) })}
          >
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="aide">{t(`${G}.joursAide`)}</p>
      <ChampDicte
        id={`mot-${el.elementId}`}
        libelle={t(`${G}.mot`)}
        rows={2}
        maxLength={500}
        value={mot}
        placeholder={t(`${G}.motAide`)}
        onChange={(v) => {
          setMot(v);
          setMotOk(false);
        }}
      />
      <div className="actions">
        <button
          type="button"
          className="bouton-petit bouton-secondaire-vert"
          disabled={mot === (el.motFamille ?? "")}
          onClick={async () => setMotOk(await onModifier({ motFamille: mot }))}
        >
          {t(`${G}.enregistrerMot`)}
        </button>
        {motOk && <span className="statut statut-ok">{t(`${G}.motEnregistre`)}</span>}
      </div>
    </div>
  );
}

/** Barre du bas, toujours visible : état de l'envoi, destinataires, « Envoyer à la famille ». */
function BarreEnvoi({
  programme,
  destinataires,
}: {
  programme: ReturnType<typeof useProgramme>;
  destinataires: EtatProgramme["destinataires"];
}) {
  const { derniere, modifie, envoi, elements, message, envoyer } = programme;
  const aJour = Boolean(derniere && !modifie);
  let statut = t(`${G}.jamaisEnvoye`);
  if (derniere && modifie) statut = t(`${G}.modifie`, { numero: derniere.numero });
  else if (derniere) {
    statut = t(`${G}.envoye`, { date: dateFr(derniere.envoyeLe), numero: derniere.numero });
  }
  return (
    <div className="barre-seance" role="region" aria-label={t(`${G}.barre`)}>
      <div className="barre-seance-texte">
        <strong className={aJour ? "texte-ok" : "texte-attente"}>{statut}</strong>
        <span className="discret">
          {destinataires.length > 0
            ? t(`${G}.destinataires`, {
                noms: destinataires.map((d) => `${d.prenom} ${d.nom}`).join(", "),
              })
            : t(`${G}.aucunDestinataire`)}
        </span>
        {message && <Message type={message.type} texte={message.texte} />}
      </div>
      <button
        type="button"
        className="bouton-terminer"
        disabled={envoi || elements.length === 0 || aJour}
        onClick={envoyer}
      >
        {aJour ? `✓ ${t(`${G}.aJour`)}` : derniere ? t(`${G}.renvoyer`) : t(`${G}.envoyer`)}
      </button>
    </div>
  );
}
