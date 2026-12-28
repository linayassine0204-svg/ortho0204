import Link from "next/link";
import { t, type LigneResume } from "@app/shared";
import type { Preparation } from "@/lib/serveur/seances";
import { dateFr, jourFr } from "@/lib/format";

const R = "web.preparation.resume";
const pourcent = (part: number) => Math.round(part * 100);
const jour = (aaaammjj: string) => dateFr(`${aaaammjj}T00:00:00Z`).slice(0, 5);

/**
 * « Depuis la dernière séance » : ce qui a été travaillé à la maison (un exercice par ligne :
 * fait combien de fois, ressenti, score) et un rappel de la dernière séance au cabinet.
 * Compact : les notes complètes ne s'ouvrent qu'à la demande.
 */
export function ResumeAvantSeance({
  patientId,
  resume,
}: {
  patientId: string;
  resume: Preparation["resume"];
}) {
  const { maison, derniereSeance } = resume;
  return (
    <section className="resume-seance" aria-labelledby="titre-resume">
      <h2 id="titre-resume">{t(`${R}.titre`)}</h2>
      <div className="resume-colonnes">
        <div className="resume-maison">
          <p className="resume-entete">
            <strong>{t(`${R}.maison`)}</strong>
            {maison && (
              <span className="discret">
                {" "}
                ·{" "}
                {t(`${R}.periodeCourte`, {
                  depuis: jour(maison.depuis),
                  jusqua: jour(maison.jusqua),
                })}
              </span>
            )}
          </p>
          {!maison ? (
            <p className="discret">{t(`${R}.pasDeProgramme`)}</p>
          ) : (
            <>
              <p className="resume-taux">
                {maison.taux === null
                  ? t(`${R}.tauxInconnu`)
                  : t(`${R}.enChiffres`, {
                      faites: maison.faites,
                      prevues: maison.prevues,
                      pourcent: pourcent(maison.taux),
                    })}
              </p>
              <table className="tableau-maison">
                <thead>
                  <tr>
                    <th scope="col">{t(`${R}.colExercice`)}</th>
                    <th scope="col">{t(`${R}.colFait`)}</th>
                    <th scope="col">{t(`${R}.colRessenti`)}</th>
                    <th scope="col">{t(`${R}.colScore`)}</th>
                  </tr>
                </thead>
                <tbody>
                  {maison.lignes.map((l) => (
                    <LigneMaison key={l.elementId} l={l} />
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>

        <div className="resume-derniere">
          {derniereSeance ? (
            <>
              <p className="resume-entete">
                <strong>{t(`${R}.derniere`, { date: jourFr(derniereSeance.date) })}</strong>
              </p>
              {derniereSeance.exercices.length > 0 && (
                <>
                  <p className="resume-sous-titre">{t(`${R}.enSeance`)} :</p>
                  <ul className="liste-cabinet" aria-label={t(`${R}.enSeance`)}>
                    {derniereSeance.exercices.map((e, i) => (
                      <li key={`${e.titre}-${i}`}>
                        {e.titre}{" "}
                        <span className="discret">· {t(`${R}.niveau`, { niveau: e.niveau })}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {derniereSeance.pointsAReprendre && (
                <p className="points-a-reprendre">
                  <strong>{t(`${R}.points`)} : </strong>
                  {derniereSeance.pointsAReprendre}
                </p>
              )}
              {derniereSeance.notes && (
                <details className="notes-derniere">
                  <summary>{t(`${R}.lireNotes`)}</summary>
                  <p className="texte-libre">{derniereSeance.notes}</p>
                </details>
              )}
            </>
          ) : (
            <p className="discret">{t(`${R}.aucuneSeance`)}</p>
          )}
          <p>
            <Link href={`/patients/${encodeURIComponent(patientId)}/fiche#seances`}>
              {t(`${R}.voirSeances`)}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

/** Une ligne par exercice du programme : ce qui a été fait, comment c'était vécu, le score. */
function LigneMaison({ l }: { l: LigneResume }) {
  const ressentis = (["FACILE", "MOYEN", "DIFFICILE"] as const)
    .filter((r) => l.ressentis[r] > 0)
    .map((r) => t(`${R}.ressentiCourt`, { n: l.ressentis[r], libelle: t(`${R}.ressentis.${r}`) }));
  const points = Math.min(l.prevues, 14);
  return (
    <tr>
      <th scope="row">
        {l.titre}
        {l.niveau !== null && (
          <span className="discret"> · {t(`${R}.niveau`, { niveau: l.niveau })}</span>
        )}
      </th>
      <td>
        <span className="pastilles" aria-hidden="true">
          {Array.from({ length: points }, (_, i) => (
            <span key={i} className={i < l.faites ? "pastille-faite" : "pastille-vide"} />
          ))}
        </span>
        <span className="visuellement-cache">
          {t(`${R}.faitSurLong`, { faites: l.faites, prevues: l.prevues })}
        </span>
        <span aria-hidden="true">
          {" "}
          {t(`${R}.faitSur`, { faites: l.faites, prevues: l.prevues })}
        </span>
      </td>
      <td>{ressentis.length > 0 ? ressentis.join(", ") : t(`${R}.ressentiAucun`)}</td>
      <td>
        {l.scoreMoyen === null ? (
          t(`${R}.scoreAucun`)
        ) : (
          <>
            {t(`${R}.scoreMoyenCourt`, { pourcent: pourcent(l.scoreMoyen) })}
            {l.dernierScore && (
              <span className="discret">
                {" "}
                (
                {t(`${R}.scoreDernier`, {
                  score: l.dernierScore.score,
                  max: l.dernierScore.scoreMax,
                })}
                )
              </span>
            )}
          </>
        )}
      </td>
    </tr>
  );
}
