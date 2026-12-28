"use client";

import { useState } from "react";
import {
  JOURS,
  SUGGESTIONS_PROGRAMME_AFFICHEES,
  jourLocal,
  planSemaine,
  rythme,
  suggererProgramme,
  t,
  type ElementEnvoye,
  type Niveau,
  type SuggestionProgramme,
  type ExerciceBibliotheque,
  type Jour,
  type PatientBibliotheque,
} from "@app/shared";
import type { CategorieFiltre } from "@/components/bibliotheque/BibliothequeSelecteur";
import { IconeCategorie } from "@/components/bibliotheque/IconeCategorie";
import { ChampDicte, NoteDictee } from "@/components/dictee/ChampDicte";
import {
  ActionsLigne,
  ChoixNiveau,
  IconeCroix,
  TitreCliquable,
} from "@/components/exercices/Commun";
import { FenetreExercice, PanneauBibliotheque } from "@/components/exercices/Fenetres";
import { Message } from "@/components/Message";
import { useProgramme, type EtatProgramme } from "./useProgramme";
import { dateFr } from "@/lib/format";

export type { EtatProgramme } from "./useProgramme";

const G = "web.programme";

/** Ce que montre la fenêtre de détail : un exercice du programme, ou une suggestion. */
type Detail =
  | { type: "element"; el: ElementEnvoye }
  | { type: "suggestion"; s: SuggestionProgramme; exercice: ExerciceBibliotheque };

/**
 * Écran Programme à la maison, sur le même modèle que la Préparation :
 * une liste compacte et ordonnée (niveau, rythme, ↑ ↓ ✕), des suggestions (règles simples :
 * dernière séance au cabinet, puis pathologie et âge), le détail d'un exercice en cliquant
 * sur son nom, la bibliothèque dans un panneau latéral (même composant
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
  const [detail, setDetail] = useState<Detail | null>(null);
  /** Lignes dont une zone est ouverte sous la ligne : les jours, ou le mot pour la famille. */
  const [ouverts, setOuverts] = useState<Record<string, Zone | undefined>>({});
  const basculer = (id: string, zone: Zone) =>
    setOuverts((o) => ({ ...o, [id]: o[id] === zone ? undefined : zone }));
  const seancesSemaine = elements.reduce((n, e) => n + rythme(e.foisParSemaine, e.jours), 0);
  const motOuvert = Object.values(ouverts).includes("mot");

  return (
    <div className="programme-ecran">
      <section className="plan-seance etape" aria-labelledby="titre-programme">
        <div className="entete-plan">
          <h2 id="titre-programme">
            <span className="numero-etape" aria-hidden="true">
              1
            </span>
            {t(`${G}.etapes.choisir`)}
          </h2>
          {elements.length > 0 && (
            <span className="discret">
              {t(elements.length > 1 ? `${G}.resume` : `${G}.resumeUn`, {
                n: elements.length,
                fois: seancesSemaine,
              })}
            </span>
          )}
        </div>
        <p className="aide">{t(`${G}.etapes.choisirAide`)}</p>

        {elements.length === 0 ? (
          <p className="plan-vide">{t(`${G}.vide`)}</p>
        ) : (
          <>
            <div className="ligne-plan ligne-programme entete-colonnes" aria-hidden="true">
              <span />
              <span />
              <span>{t(`${G}.colonnes.exercice`)}</span>
              <span>{t(`${G}.colonnes.niveau`)}</span>
              <span>{t(`${G}.colonnes.jours`)}</span>
              <span />
            </div>
            <ol className="liste-plan" aria-label={t(`${G}.actuel`)}>
              {elements.map((el, i) => (
                <LigneProgramme
                  key={el.elementId}
                  el={el}
                  numero={i + 1}
                  premier={i === 0}
                  dernier={i === elements.length - 1}
                  ouvert={ouverts[el.elementId]}
                  onBasculer={(zone) => basculer(el.elementId, zone)}
                  onDetail={() => setDetail({ type: "element", el })}
                  onModifier={(champs) => modifier(el, champs)}
                  onDeplacer={(d) => deplacer(i, d)}
                  onRetirer={() => retirer(el)}
                />
              ))}
            </ol>
          </>
        )}
        <button type="button" className="bouton-ajouter-plan" onClick={() => setBibliotheque(true)}>
          + {t("web.exercices.ajouterBibliotheque")}
        </button>
        {motOuvert && <NoteDictee />}

        <Suggestions
          patient={patient}
          exercices={exercices}
          vusEnSeance={initial.vusEnSeance}
          dansLeProgramme={elements.map((e) => e.exerciceId)}
          ajouter={ajouter}
          onDetail={(s, exercice) => setDetail({ type: "suggestion", s, exercice })}
        />
      </section>

      <ApercuSemaine elements={elements} prenom={patient.prenom} />

      <BarreEnvoi programme={programme} destinataires={initial.destinataires} />

      <FenetreExercice
        detail={
          detail &&
          (detail.type === "element"
            ? {
                cle: detail.el.elementId,
                titre: detail.el.titre,
                consigne: detail.el.consigne,
                niveau: detail.el.niveau,
                contexte: t(`${G}.dansLeProgramme`, { niveau: detail.el.niveau }),
                exercice: exercices.find((e) => e.id === detail.el.exerciceId) ?? null,
              }
            : {
                cle: `suggestion-${detail.exercice.id}`,
                titre: detail.exercice.titre,
                consigne: detail.exercice.apercuConsigne,
                niveau: detail.s.niveau,
                contexte: `${t(`${G}.suggestions.titre`)} · ${t(`${G}.suggestions.raisons.${detail.s.raison}`)}`,
                exercice: detail.exercice,
              })
        }
        onFermer={() => setDetail(null)}
        action={(niveau) => {
          if (!detail) return null;
          const niv = t("web.bibliotheque.niveauCourt", { niveau });
          if (detail.type === "suggestion") {
            return {
              libelle: t(`${G}.suggestions.ajouterNiveau`, { niveau: niv }),
              onClick: async () => {
                if (await ajouter(detail.exercice, niveau)) setDetail(null);
              },
            };
          }
          if (niveau === detail.el.niveau) return null;
          return {
            libelle: t("web.exercices.changerNiveau", { niveau: niv }),
            onClick: async () => {
              if (await modifier(detail.el, { niveau })) setDetail(null);
            },
          };
        }}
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

/**
 * Suggestions (règles simples, sans IA) : d'abord ce qui a été travaillé à la dernière séance
 * au cabinet, au même niveau ; puis des exercices nouveaux de la pathologie et de l'âge du
 * patient. On en voit 3 à la fois ; « Écarter » ou « Proposer d'autres suggestions » passe
 * aux suivantes. Ajouter en fait un exercice du programme (3 fois par semaine, à régler).
 */
function Suggestions({
  patient,
  exercices,
  vusEnSeance,
  dansLeProgramme,
  ajouter,
  onDetail,
}: {
  patient: PatientBibliotheque;
  exercices: ExerciceBibliotheque[];
  vusEnSeance: EtatProgramme["vusEnSeance"];
  dansLeProgramme: string[];
  ajouter: (exercice: ExerciceBibliotheque, niveau: Niveau) => Promise<boolean>;
  onDetail: (s: SuggestionProgramme, exercice: ExerciceBibliotheque) => void;
}) {
  const [ecartees, setEcartees] = useState<Set<string>>(new Set());
  const [niveaux, setNiveaux] = useState<Record<string, Niveau>>({});
  const [enCours, setEnCours] = useState<string | null>(null);
  const [aucuneAutre, setAucuneAutre] = useState(false);
  const parId = new Map(exercices.map((e) => [e.id, e]));
  const toutes = suggererProgramme({ patient, exercices, vusEnSeance, dansLeProgramme })
    .filter((s) => !ecartees.has(s.exerciceId))
    .map((s) => ({ ...s, niveau: niveaux[s.exerciceId] ?? s.niveau }));
  const visibles = toutes.slice(0, SUGGESTIONS_PROGRAMME_AFFICHEES);
  const ecarter = (ids: string[]) => {
    setAucuneAutre(false);
    setEcartees((e) => new Set([...e, ...ids]));
  };
  async function ajouterSuggestion(s: SuggestionProgramme) {
    const exercice = parId.get(s.exerciceId);
    if (!exercice) return;
    setEnCours(s.exerciceId);
    await ajouter(exercice, s.niveau);
    setEnCours(null);
  }
  async function toutAjouter() {
    for (const s of visibles) await ajouterSuggestion(s);
  }
  function autres() {
    if (toutes.length <= visibles.length) setAucuneAutre(true);
    else ecarter(visibles.map((s) => s.exerciceId));
  }

  return (
    <div className="suggestions" aria-labelledby="titre-suggestions-programme">
      <h3 id="titre-suggestions-programme">{t(`${G}.suggestions.titre`)}</h3>
      <p className="aide">{t(`${G}.suggestions.aide`, { prenom: patient.prenom })}</p>
      {visibles.length === 0 ? (
        <p className="discret">{t(`${G}.suggestions.aucune`)}</p>
      ) : (
        <ul className="liste-suggestions" aria-label={t(`${G}.suggestions.titre`)}>
          {visibles.map((s) => {
            const ex = parId.get(s.exerciceId);
            if (!ex) return null;
            const occupe = enCours === s.exerciceId;
            return (
              <li
                key={s.exerciceId}
                className="ligne-suggestion ligne-programme"
                aria-label={ex.titre}
              >
                <span aria-hidden="true" />
                <IconeCategorie slug={ex.categorie.slug} />
                <div className="ligne-plan-texte">
                  <TitreCliquable titre={ex.titre} onDetail={() => onDetail(s, ex)} />
                  <span className="discret ligne-consigne">
                    {t(`${G}.suggestions.raisons.${s.raison}`)}
                  </span>
                </div>
                <ChoixNiveau
                  niveau={s.niveau}
                  titre={ex.titre}
                  desactive={occupe}
                  onNiveau={(n) => setNiveaux((v) => ({ ...v, [s.exerciceId]: n }))}
                />
                <span className="duree-plan">
                  {t("web.bibliotheque.minutes", { minutes: ex.dureeMinutes })}
                </span>
                <div className="ligne-plan-actions">
                  <button
                    type="button"
                    className="bouton-petit bouton-accepter"
                    disabled={occupe}
                    onClick={() => void ajouterSuggestion(s)}
                    aria-label={`${t(`${G}.ajouter`)} : ${ex.titre}`}
                  >
                    {t(`${G}.suggestions.ajouterCourt`)}
                  </button>
                  <button
                    type="button"
                    className="bouton-icone bouton-retirer"
                    disabled={occupe}
                    onClick={() => ecarter([s.exerciceId])}
                    aria-label={`${t(`${G}.suggestions.ecarter`)} : ${ex.titre}`}
                    title={t(`${G}.suggestions.ecarter`)}
                  >
                    <IconeCroix />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {aucuneAutre && (
        <Message
          type="info"
          texte={t(`${G}.suggestions.aucuneAutre`, { prenom: patient.prenom })}
        />
      )}
      {visibles.length > 0 && (
        <div className="actions">
          {visibles.length > 1 && (
            <button
              type="button"
              className="bouton-secondaire-vert"
              disabled={enCours !== null}
              onClick={() => void toutAjouter()}
            >
              {t(`${G}.suggestions.toutAjouter`)}
            </button>
          )}
          <button type="button" className="bouton-lien" onClick={autres}>
            {t(`${G}.suggestions.autres`)}
          </button>
        </div>
      )}
    </div>
  );
}

/** Rythme en clair : « Lun · Mer · Ven » si des jours sont fixés, sinon « 3 fois / sem. ». */
function libelleRythme(el: ElementEnvoye) {
  return el.jours.length > 0
    ? el.jours.map((j) => t(`${G}.joursCourts.${j}`)).join(" · ")
    : t(`${G}.foisSemaine`, { n: el.foisParSemaine });
}

type Zone = "jours" | "mot";

/**
 * Une ligne du programme : numéro, exercice (nom cliquable → détail) et, en dessous, le mot
 * pour la famille (ou un lien pour en écrire un), niveau, jours (clic : choix des jours sous
 * la ligne), ↑ ↓ ✕.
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
  ouvert: Zone | undefined;
  onBasculer: (zone: Zone) => void;
  onDetail: () => void;
  onModifier: (champs: Partial<ElementEnvoye>) => Promise<boolean>;
  onDeplacer: (decalage: -1 | 1) => void;
  onRetirer: () => void;
}) {
  const idZone = `zone-${el.elementId}`;
  return (
    <li className={`ligne-plan ligne-programme ${ouvert ? "ouverte" : ""}`} aria-label={el.titre}>
      <span className="numero-plan" aria-hidden="true">
        {numero}
      </span>
      <IconeCategorie slug={el.categorie.slug} />
      <div className="ligne-plan-texte">
        <TitreCliquable titre={el.titre} onDetail={onDetail} />
        <button
          type="button"
          className={`lien-mot ${el.motFamille ? "" : "vide"}`}
          aria-expanded={ouvert === "mot"}
          aria-controls={idZone}
          aria-label={`${t(el.motFamille ? `${G}.motModifier` : `${G}.motAjouter`)} : ${el.titre}`}
          onClick={() => onBasculer("mot")}
        >
          <span aria-hidden="true">💬 </span>
          {el.motFamille ? `« ${el.motFamille} »` : t(`${G}.motAjouter`)}
        </button>
      </div>
      <ChoixNiveau
        niveau={el.niveau}
        titre={el.titre}
        onNiveau={(niveau) => void onModifier({ niveau })}
      />
      <button
        type="button"
        className="bouton-rythme"
        aria-expanded={ouvert === "jours"}
        aria-controls={idZone}
        aria-label={`${t(`${G}.reglages`)} : ${el.titre} (${libelleRythme(el)})`}
        onClick={() => onBasculer("jours")}
      >
        <span>{libelleRythme(el)}</span>
        <span aria-hidden="true" className="chevron">
          {ouvert === "jours" ? "▴" : "▾"}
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
      {ouvert === "jours" && <ChoixJours id={idZone} el={el} onModifier={onModifier} />}
      {ouvert === "mot" && (
        <MotFamille
          id={idZone}
          el={el}
          onModifier={onModifier}
          onFermer={() => onBasculer("mot")}
        />
      )}
    </li>
  );
}

/** Jours fixes, ou nombre de fois par semaine. Enregistré à chaque clic. */
function ChoixJours({
  id,
  el,
  onModifier,
}: {
  id: string;
  el: ElementEnvoye;
  onModifier: (champs: Partial<ElementEnvoye>) => Promise<boolean>;
}) {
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
        <span className="discret ou">{t(`${G}.ou`)}</span>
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
    </div>
  );
}

/** Mot pour la famille : écrit (ou dicté) sous la ligne, enregistré avec « Enregistrer ». */
function MotFamille({
  id,
  el,
  onModifier,
  onFermer,
}: {
  id: string;
  el: ElementEnvoye;
  onModifier: (champs: Partial<ElementEnvoye>) => Promise<boolean>;
  onFermer: () => void;
}) {
  const [mot, setMot] = useState(el.motFamille ?? "");
  return (
    <div className="reglages-programme" id={id}>
      <ChampDicte
        id={`mot-${el.elementId}`}
        libelle={t(`${G}.mot`)}
        rows={2}
        maxLength={500}
        value={mot}
        placeholder={t(`${G}.motAide`)}
        onChange={setMot}
      />
      <div className="actions">
        <button
          type="button"
          className="bouton-petit bouton-accepter"
          disabled={mot === (el.motFamille ?? "")}
          onClick={async () => {
            if (await onModifier({ motFamille: mot })) onFermer();
          }}
        >
          {t(`${G}.enregistrerMot`)}
        </button>
        <button type="button" className="bouton-lien" onClick={onFermer}>
          {t(`${G}.annuler`)}
        </button>
      </div>
    </div>
  );
}

/**
 * Étape 2 : la semaine telle que la famille la verra (lundi → dimanche), recalculée à chaque
 * changement. Les exercices sans jour fixe sont listés à part (« quand vous voulez »).
 */
function ApercuSemaine({ elements, prenom }: { elements: ElementEnvoye[]; prenom: string }) {
  const plan = planSemaine(elements, jourLocal(new Date()).date);
  return (
    <section className="etape apercu-semaine" aria-labelledby="titre-semaine">
      <h2 id="titre-semaine">
        <span className="numero-etape" aria-hidden="true">
          2
        </span>
        {t(`${G}.etapes.verifier`, { prenom })}
      </h2>
      <p className="aide">{t(`${G}.etapes.verifierAide`)}</p>
      {elements.length === 0 ? (
        <p className="discret">{t(`${G}.semaine.vide`)}</p>
      ) : (
        <>
          <ol className="grille-semaine" aria-label={t(`${G}.etapes.verifier`, { prenom })}>
            {plan.jours.map((j) => (
              <li
                key={j.jour}
                className={j.elements.length === 0 ? "repos" : ""}
                aria-label={t(`${G}.joursLongs.${j.jour}`)}
              >
                <strong>{t(`${G}.joursCourts.${j.jour}`)}</strong>
                {j.elements.length === 0 ? (
                  <span className="discret">{t(`${G}.semaine.repos`)}</span>
                ) : (
                  <ul>
                    {j.elements.map((e) => (
                      <li key={e.elementId}>{e.titre}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
          {plan.sansJourFixe.length > 0 && (
            <p className="libre-semaine">
              <strong>{t(`${G}.semaine.libre`)}</strong>{" "}
              {plan.sansJourFixe
                .map((e) => `${e.titre} (${t(`${G}.foisSemaine`, { n: e.foisParSemaine })})`)
                .join(" · ")}
            </p>
          )}
        </>
      )}
    </section>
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
      <span className="numero-etape" aria-hidden="true">
        3
      </span>
      <div className="barre-seance-texte">
        <span className="etiquette-etape">{t(`${G}.etapes.envoyer`)}</span>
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
