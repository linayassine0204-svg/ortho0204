"use client";

import { useEffect, useRef, useState } from "react";
import {
  NIVEAUX,
  dureeSeance,
  materielSeance,
  t,
  type ExerciceBibliotheque,
  type Niveau,
  type PatientBibliotheque,
} from "@app/shared";
import {
  BibliothequeSelecteur,
  type CategorieFiltre,
} from "@/components/bibliotheque/BibliothequeSelecteur";
import { IconeCategorie } from "@/components/bibliotheque/IconeCategorie";
import { Message } from "@/components/Message";
import type { MessageEcran } from "@/components/programme/useProgramme";
import { envoyerJson } from "@/lib/client/api";
import { jourFr } from "@/lib/format";
import type { ElementSeanceVue, Preparation } from "@/lib/serveur/seances";
import { Dictee } from "./Dictee";
import { ResumeAvantSeance } from "./ResumeAvantSeance";

const P = "web.preparation";

/**
 * Préparer la prochaine séance, dans l'ordre où l'orthophoniste réfléchit :
 * 1. « Depuis la dernière séance » : ce qui a été travaillé à la maison, la dernière séance ;
 * 2. « Plan de la séance » : la liste ordonnée des exercices, puis les suggestions (règles
 *    simples) ; la bibliothèque s'ouvre dans un panneau (même composant <BibliothequeSelecteur>) ;
 * 3. « À préparer » : le matériel, la fiche PDF, terminer la séance ;
 * 4. les notes de la séance, repliables.
 */
export function EcranPreparation({
  patient,
  initial,
  exercices,
  categories,
}: {
  patient: PatientBibliotheque;
  initial: Preparation;
  exercices: ExerciceBibliotheque[];
  categories: CategorieFiltre[];
}) {
  const [preparation, setPreparation] = useState(initial);

  /** Après « Terminer » : on relit la préparation (nouvelle séance proposée). */
  async function recharger() {
    const r = await fetch(`/api/patients/${encodeURIComponent(patient.id)}/preparation`, {
      credentials: "same-origin",
    });
    if (r.ok) setPreparation((await r.json()) as Preparation);
  }

  return (
    <div className="preparation-ecran">
      <ResumeAvantSeance patientId={patient.id} resume={preparation.resume} />
      <Seance
        // Nouvelle séance : on repart d'un état propre.
        key={preparation.seance.id}
        patient={patient}
        preparation={preparation}
        exercices={exercices}
        categories={categories}
        onTerminee={recharger}
      />
    </div>
  );
}

function Seance({
  patient,
  preparation,
  exercices,
  categories,
  onTerminee,
}: {
  patient: PatientBibliotheque;
  preparation: Preparation;
  exercices: ExerciceBibliotheque[];
  categories: CategorieFiltre[];
  onTerminee: () => Promise<void>;
}) {
  const { seance } = preparation;
  const [elements, setElements] = useState<ElementSeanceVue[]>(seance.elements);
  const [message, setMessage] = useState<MessageEcran>(null);
  const [bibliotheque, setBibliotheque] = useState(false);
  /** Ligne en cours d'enregistrement : ses boutons sont désactivés (pas de double clic). */
  const [enCours, setEnCours] = useState<string | null>(null);
  const base = `/api/patients/${encodeURIComponent(patient.id)}/seances/${encodeURIComponent(seance.id)}`;

  const plan = elements.filter((e) => e.retenu);
  const suggestions = elements.filter((e) => !e.retenu);

  /** Remplace (ou ajoute à la fin du plan) un élément renvoyé par l'API. */
  const integrer = (el: ElementSeanceVue) =>
    setElements((liste) =>
      liste.some((x) => x.id === el.id)
        ? liste.map((x) => (x.id === el.id ? el : x))
        : [...liste, el],
    );

  async function appel<T>(
    url: string,
    corps?: unknown,
    methode?: "POST" | "PUT" | "PATCH" | "DELETE",
  ) {
    const r = await envoyerJson<T>(url, corps, methode);
    if (!r.ok) {
      setMessage({ type: "erreur", texte: r.message });
      return null;
    }
    setMessage(null);
    return r.donnees ?? ({} as T);
  }

  async function ajouterDepuisBibliotheque(exercice: ExerciceBibliotheque, niveau: Niveau) {
    const d = await appel<{ element: ElementSeanceVue }>(`${base}/elements`, {
      exerciceId: exercice.id,
      niveau,
    });
    if (!d) return false;
    // Une suggestion acceptée par la bibliothèque passe à la fin du plan.
    setElements((liste) => [...liste.filter((x) => x.id !== d.element.id), d.element]);
    return true;
  }

  async function modifier(el: ElementSeanceVue, champs: { retenu?: true; niveau?: number }) {
    setEnCours(el.id);
    const d = await appel<{ element: ElementSeanceVue }>(
      `${base}/elements/${encodeURIComponent(el.id)}`,
      champs,
      "PATCH",
    );
    setEnCours(null);
    if (d) integrer(d.element);
    return Boolean(d);
  }

  async function retirer(el: ElementSeanceVue) {
    setEnCours(el.id);
    const d = await appel(`${base}/elements/${encodeURIComponent(el.id)}`, undefined, "DELETE");
    setEnCours(null);
    if (d) setElements((liste) => liste.filter((x) => x.id !== el.id));
  }

  async function deplacer(index: number, decalage: -1 | 1) {
    const cible = index + decalage;
    if (cible < 0 || cible >= plan.length) return;
    const nouvel = [...plan];
    [nouvel[index], nouvel[cible]] = [
      nouvel[cible] as ElementSeanceVue,
      nouvel[index] as ElementSeanceVue,
    ];
    const avant = elements;
    setElements([...nouvel, ...suggestions]); // affichage immédiat, annulé si refus
    const d = await appel<{ elements: ElementSeanceVue[] }>(
      `${base}/ordre`,
      { elementIds: nouvel.map((e) => e.id) },
      "PUT",
    );
    if (!d) setElements(avant);
  }

  async function toutAjouter() {
    for (const el of suggestions) {
      if (!(await modifier(el, { retenu: true }))) return;
    }
  }

  async function autresSuggestions() {
    const d = await appel<{ elements: ElementSeanceVue[] }>(`${base}/proposition`, {});
    if (d) setElements(d.elements);
  }

  async function terminer() {
    if (!window.confirm(t(`${P}.terminerConfirmer`))) return;
    if (await appel(`${base}/terminer`, {})) await onTerminee();
  }

  return (
    <div className="preparation-zones">
      <div className="preparation-centre">
        <section className="plan-seance" aria-labelledby="titre-plan">
          <div className="entete-plan">
            <h2 id="titre-plan">{t(`${P}.plan.titre`)}</h2>
            <span className="discret">
              {t(`${P}.seanceDu`, { date: jourFr(seance.date) })} ·{" "}
              {t(plan.length > 1 ? `${P}.plan.resume` : `${P}.plan.resumeUn`, {
                n: plan.length,
                minutes: dureeSeance(plan),
              })}
            </span>
          </div>
          {message && <Message type={message.type} texte={message.texte} />}

          {plan.length === 0 ? (
            <p className="plan-vide">{t(`${P}.plan.vide`)}</p>
          ) : (
            <ol className="liste-plan" aria-label={t(`${P}.plan.titre`)}>
              {plan.map((el, i) => (
                <LignePlan
                  key={el.id}
                  el={el}
                  numero={i + 1}
                  premier={i === 0}
                  dernier={i === plan.length - 1}
                  occupe={enCours !== null}
                  onNiveau={(niveau) => modifier(el, { niveau })}
                  onDeplacer={(d) => deplacer(i, d)}
                  onRetirer={() => retirer(el)}
                />
              ))}
            </ol>
          )}
          <button
            type="button"
            className="bouton-ajouter-plan"
            onClick={() => setBibliotheque(true)}
          >
            + {t(`${P}.plan.ajouterBibliotheque`)}
          </button>

          <div className="suggestions" aria-labelledby="titre-suggestions">
            <h3 id="titre-suggestions">{t(`${P}.plan.suggestions`)}</h3>
            <p className="aide">{t(`${P}.plan.suggestionsAide`, { prenom: patient.prenom })}</p>
            {suggestions.length === 0 ? (
              <p className="discret">{t(`${P}.plan.aucuneSuggestion`)}</p>
            ) : (
              <ul className="liste-suggestions" aria-label={t(`${P}.plan.suggestions`)}>
                {suggestions.map((el) => (
                  <LigneSuggestion
                    key={el.id}
                    el={el}
                    occupe={enCours === el.id}
                    onAjouter={() => modifier(el, { retenu: true })}
                    onNiveau={(niveau) => modifier(el, { niveau })}
                    onEcarter={() => retirer(el)}
                  />
                ))}
              </ul>
            )}
            <div className="actions">
              {suggestions.length > 1 && (
                <button type="button" className="bouton-secondaire-vert" onClick={toutAjouter}>
                  {t(`${P}.plan.toutAjouter`)}
                </button>
              )}
              <button type="button" className="bouton-lien" onClick={autresSuggestions}>
                {t(`${P}.plan.autres`)}
              </button>
            </div>
          </div>
        </section>

        <NotesSeance base={base} seance={seance} />
      </div>

      <APreparer base={base} plan={plan} seance={seance} onTerminer={terminer} />

      <TiroirBibliotheque
        ouvert={bibliotheque}
        onFermer={() => setBibliotheque(false)}
        patient={patient}
        exercices={exercices}
        categories={categories}
        onAjouter={ajouterDepuisBibliotheque}
      />
    </div>
  );
}

function ChoixNiveau({
  niveau,
  titre,
  onNiveau,
}: {
  niveau: Niveau;
  titre: string;
  onNiveau: (n: Niveau) => void;
}) {
  return (
    <select
      className="choix-niveau-compact"
      value={niveau}
      aria-label={`${t(`${P}.plan.niveau`)} : ${titre}`}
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

/** Une ligne du plan : numéro, exercice, niveau, durée, consigne ; ordre et retrait. */
function LignePlan({
  el,
  numero,
  premier,
  dernier,
  occupe,
  onNiveau,
  onDeplacer,
  onRetirer,
}: {
  el: ElementSeanceVue;
  numero: number;
  premier: boolean;
  dernier: boolean;
  occupe: boolean;
  onNiveau: (n: Niveau) => void;
  onDeplacer: (d: -1 | 1) => void;
  onRetirer: () => void;
}) {
  return (
    <li className="ligne-plan" aria-label={el.titre}>
      <span className="numero-plan" aria-hidden="true">
        {numero}
      </span>
      <IconeCategorie slug={el.categorie.slug} />
      <div className="ligne-plan-texte">
        <strong>{el.titre}</strong>
        <span className="discret ligne-consigne">{el.consigne}</span>
      </div>
      <ChoixNiveau niveau={el.niveau} titre={el.titre} onNiveau={onNiveau} />
      <span className="duree-plan">
        {t("web.bibliotheque.minutes", { minutes: el.dureeMinutes })}
      </span>
      <div className="ligne-plan-actions">
        <button
          type="button"
          className="bouton-icone"
          disabled={premier || occupe}
          onClick={() => onDeplacer(-1)}
          aria-label={`${t(`${P}.plan.monter`)} : ${el.titre}`}
        >
          ↑
        </button>
        <button
          type="button"
          className="bouton-icone"
          disabled={dernier || occupe}
          onClick={() => onDeplacer(1)}
          aria-label={`${t(`${P}.plan.descendre`)} : ${el.titre}`}
        >
          ↓
        </button>
        <button
          type="button"
          className="bouton-icone bouton-retirer"
          disabled={occupe}
          onClick={onRetirer}
          aria-label={`${t(`${P}.plan.retirer`)} : ${el.titre}`}
        >
          ✕
        </button>
      </div>
    </li>
  );
}

/** Suggestion : exercice, raison, niveau proposé ; « Ajouter au plan » ou « Écarter ». */
function LigneSuggestion({
  el,
  occupe,
  onAjouter,
  onNiveau,
  onEcarter,
}: {
  el: ElementSeanceVue;
  occupe: boolean;
  onAjouter: () => void;
  onNiveau: (n: Niveau) => void;
  onEcarter: () => void;
}) {
  return (
    <li className="ligne-suggestion" aria-label={el.titre}>
      <IconeCategorie slug={el.categorie.slug} />
      <div className="ligne-plan-texte">
        <strong>{el.titre}</strong>
        <span className="discret">
          {el.raison
            ? t(`${P}.seance.raisons.${el.raison}`)
            : t(`${P}.seance.origines.${el.origine}`)}
        </span>
      </div>
      <ChoixNiveau niveau={el.niveau} titre={el.titre} onNiveau={onNiveau} />
      <button
        type="button"
        className="bouton-accepter"
        disabled={occupe}
        onClick={onAjouter}
        aria-label={`${t(`${P}.plan.ajouter`)} : ${el.titre}`}
      >
        {t(`${P}.plan.ajouter`)}
      </button>
      <button
        type="button"
        className="bouton-lien"
        disabled={occupe}
        onClick={onEcarter}
        aria-label={`${t(`${P}.plan.ecarter`)} : ${el.titre}`}
      >
        {t(`${P}.plan.ecarter`)}
      </button>
    </li>
  );
}

/** Colonne « À préparer » : matériel à cocher, matériel en plus, fiche PDF, fin de séance. */
function APreparer({
  base,
  plan,
  seance,
  onTerminer,
}: {
  base: string;
  plan: ElementSeanceVue[];
  seance: Preparation["seance"];
  onTerminer: () => void;
}) {
  const materiel = materielSeance(plan);
  const [enPlus, setEnPlus] = useState(seance.materiel ?? "");
  const [enregistre, setEnregistre] = useState(seance.materiel ?? "");
  return (
    <aside className="a-preparer" aria-labelledby="titre-a-preparer">
      <h2 id="titre-a-preparer">{t(`${P}.aPreparer.titre`)}</h2>
      {materiel.length === 0 ? (
        <p className="discret">{t(`${P}.aPreparer.aucun`)}</p>
      ) : (
        <ul className="liste-materiel" aria-label={t(`${P}.materiel.titre`)}>
          {materiel.map((m) => (
            <li key={m.nom}>
              <label className="choix">
                <input type="checkbox" />
                <span>
                  <strong>{m.nom}</strong>
                  <span className="discret">
                    {" "}
                    {t(`${P}.aPreparer.pour`, { exercices: m.exercices.join(", ") })}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <label className="champ">
        <span>{t(`${P}.aPreparer.enPlus`)}</span>
        <input
          type="text"
          maxLength={300}
          value={enPlus}
          placeholder={t(`${P}.materiel.enPlusAide`)}
          onChange={(e) => setEnPlus(e.currentTarget.value)}
        />
      </label>
      {enPlus !== enregistre && (
        <button
          type="button"
          className="bouton-secondaire-vert"
          onClick={async () => {
            const r = await envoyerJson(base, { materiel: enPlus }, "PATCH");
            if (r.ok) setEnregistre(enPlus);
          }}
        >
          {t(`${P}.aPreparer.enregistrerEnPlus`)}
        </button>
      )}
      <a className="bouton bouton-exporter" href={`${base}/pdf`} target="_blank" rel="noopener">
        {t(`${P}.pdf.exporter`)}
      </a>
      <button type="button" className="bouton-terminer" onClick={onTerminer}>
        {t(`${P}.terminer`)}
      </button>
    </aside>
  );
}

/**
 * Panneau latéral de la bibliothèque : le composant <BibliothequeSelecteur> (mode sélection,
 * filtres pré-réglés sur le patient), ouvert seulement quand on veut ajouter un exercice.
 */
function TiroirBibliotheque({
  ouvert,
  onFermer,
  patient,
  exercices,
  categories,
  onAjouter,
}: {
  ouvert: boolean;
  onFermer: () => void;
  patient: PatientBibliotheque;
  exercices: ExerciceBibliotheque[];
  categories: CategorieFiltre[];
  onAjouter: (exercice: ExerciceBibliotheque, niveau: Niveau) => Promise<boolean>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ouvert && !d.open) {
      // showModal : focus gardé dans le panneau, Échap pour fermer (à défaut : simple ouverture).
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
    } else if (!ouvert && d.open) {
      if (typeof d.close === "function") d.close();
      else d.removeAttribute("open");
    }
  }, [ouvert]);

  return (
    <dialog
      ref={ref}
      className="tiroir-bibliotheque"
      aria-label={t("web.bibliotheque.titreSelection", { prenom: patient.prenom })}
      onClose={onFermer}
    >
      <div className="tiroir-entete">
        <h2>{t(`${P}.tiroir.titre`)}</h2>
        <button type="button" className="bouton-secondaire-vert" onClick={onFermer}>
          {t(`${P}.tiroir.fermer`)}
        </button>
      </div>
      {ouvert && (
        <BibliothequeSelecteur
          mode="selection"
          patient={patient}
          exercices={exercices}
          categories={categories}
          libelleAjouter={t(`${P}.tiroir.ajouter`)}
          onAjouter={onAjouter}
        />
      )}
    </dialog>
  );
}

/** Notes prises pendant ou après la séance (clavier, ou dictée locale si disponible). */
function NotesSeance({ base, seance }: { base: string; seance: Preparation["seance"] }) {
  const [valeurs, setValeurs] = useState({
    objectifs: seance.objectifs ?? "",
    notes: seance.notes ?? "",
    pointsAReprendre: seance.pointsAReprendre ?? "",
  });
  const [etat, setEtat] = useState<MessageEcran>(null);
  type Champ = keyof typeof valeurs;
  const changer = (champ: Champ, valeur: string) => {
    setValeurs((v) => ({ ...v, [champ]: valeur }));
    setEtat(null);
  };
  const ajouterDicte = (champ: Champ) => (texte: string) =>
    setValeurs((v) => ({ ...v, [champ]: v[champ] ? `${v[champ]} ${texte}` : texte }));

  async function enregistrer() {
    const r = await envoyerJson(base, valeurs, "PATCH");
    setEtat(
      r.ok
        ? { type: "succes", texte: t(`${P}.notes.enregistrees`) }
        : { type: "erreur", texte: r.message },
    );
  }

  const champ = (nom: Champ, libelle: string, lignes: number, dictee: boolean, aide?: string) => (
    <div className="champ-notes">
      <label className="champ">
        <span>{libelle}</span>
        <textarea
          rows={lignes}
          maxLength={10_000}
          value={valeurs[nom]}
          placeholder={aide}
          onChange={(e) => changer(nom, e.currentTarget.value)}
        />
      </label>
      {dictee && <Dictee libelle={libelle} onTexte={ajouterDicte(nom)} />}
    </div>
  );

  const remplies = Boolean(valeurs.objectifs || valeurs.notes || valeurs.pointsAReprendre);
  return (
    <details className="bloc-notes" open={remplies}>
      <summary>
        <h2>{t(`${P}.notes.replier`)}</h2>
      </summary>
      {champ("objectifs", t(`${P}.notes.objectifs`), 2, false)}
      {champ("notes", t(`${P}.notes.notes`), 4, true, t(`${P}.notes.notesAide`))}
      {champ("pointsAReprendre", t(`${P}.notes.points`), 2, true)}
      <div className="actions">
        <button type="button" onClick={enregistrer}>
          {t(`${P}.notes.enregistrer`)}
        </button>
        {etat && <Message type={etat.type} texte={etat.texte} />}
      </div>
    </details>
  );
}
