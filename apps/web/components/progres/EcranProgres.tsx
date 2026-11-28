import Link from "next/link";
import {
  PERIODES_PROGRES,
  jourFr,
  t,
  type PeriodeProgres,
  type Progres,
  type ScoreDansLeTemps,
  type SemaineProgres,
} from "@app/shared";
import type { DonneesProgres } from "@/lib/serveur/progres";

const P = "web.progres";
const pourcent = (x: number) => `${Math.round(x * 100)} %`;
const virgule = (x: number) => x.toFixed(1).replace(".", ",");
const court = (jour: string) => jourFr(jour).slice(0, 5);

/**
 * Sous-partie Progrès : deux chiffres clés, exercices faits par semaine (semaines creuses
 * en ambre, hachurées et nommées), scores par exercice et par niveau dans le temps.
 * Des chiffres seulement : aucune conclusion automatique.
 */
export function EcranProgres({
  patientId,
  semaines,
  donnees,
}: {
  patientId: string;
  semaines: PeriodeProgres;
  donnees: DonneesProgres;
}) {
  const { progres, programmeEnvoye } = donnees;
  return (
    <div className="progres">
      <nav className="choix-periode" aria-label={t(`${P}.periode`)}>
        <span>{t(`${P}.periode`)} :</span>
        {PERIODES_PROGRES.map((n) => (
          <Link
            key={n}
            href={`/patients/${encodeURIComponent(patientId)}/progres?semaines=${n}`}
            className={`onglet-periode ${n === semaines ? "actif" : ""}`}
            aria-current={n === semaines ? "page" : undefined}
          >
            {t(`${P}.semaines`, { n })}
          </Link>
        ))}
      </nav>
      <p className="discret">
        {t(`${P}.jusqua`, {
          debut: jourFr(progres.periode.debut),
          fin: jourFr(progres.periode.fin),
        })}{" "}
        {t(`${P}.lecture`)}
      </p>

      {!programmeEnvoye ? (
        <p className="carte">{t(`${P}.aucuneDonnee`)}</p>
      ) : (
        <>
          <ChiffresCles progres={progres} />
          <section className="carte" aria-labelledby="titre-semaines">
            <h2 id="titre-semaines">{t(`${P}.parSemaine`)}</h2>
            <BarresSemaines semaines={progres.semaines} />
            <TableauSemaines semaines={progres.semaines} />
          </section>
          <section className="carte" aria-labelledby="titre-scores">
            <h2 id="titre-scores">{t(`${P}.scores`)}</h2>
            <Scores scores={progres.scores} semaines={progres.semaines} />
          </section>
        </>
      )}
    </div>
  );
}

function ChiffresCles({ progres }: { progres: Progres }) {
  return (
    <div className="chiffres-cles">
      <div className="chiffre-cle">
        <p className="chiffre-libelle">{t(`${P}.taux`)}</p>
        <p className="chiffre-valeur">{progres.taux === null ? "—" : pourcent(progres.taux)}</p>
        <p className="discret">
          {progres.prevues > 0
            ? t(`${P}.tauxDetail`, { faites: progres.faites, prevues: progres.prevues })
            : t(`${P}.tauxAucun`)}
        </p>
      </div>
      <div className="chiffre-cle">
        <p className="chiffre-libelle">{t(`${P}.ressenti`)}</p>
        <p className="chiffre-valeur">
          {progres.ressentiMoyen === null
            ? "—"
            : t(`${P}.ressentiValeur`, { valeur: virgule(progres.ressentiMoyen) })}
        </p>
        <p className="discret">
          {progres.ressentiMoyen === null
            ? t(`${P}.ressentiAucun`)
            : `${t(`${P}.ressentiEchelle`)} — ${t(`${P}.ressentiDetail`, {
                facile: progres.ressentis.FACILE,
                moyen: progres.ressentis.MOYEN,
                difficile: progres.ressentis.DIFFICILE,
              })}`}
        </p>
      </div>
    </div>
  );
}

/** Libellé d'une barre (infobulle, lecteur d'écran), au singulier pour 0 ou 1 exercice. */
const libelleBarre = (s: SemaineProgres) => {
  const un = s.faites <= 1;
  const params = { date: jourFr(s.debut), faites: s.faites, prevues: s.prevues };
  if (s.prevues > 0) return t(un ? `${P}.barreUn` : `${P}.barre`, params);
  return t(un ? `${P}.barreSansPrevuUn` : `${P}.barreSansPrevu`, params);
};

/** Barres : exercices faits par semaine ; trait = prévus ; semaine creuse en ambre hachuré. */
export function BarresSemaines({ semaines }: { semaines: SemaineProgres[] }) {
  const largeur = 640;
  const hauteur = 220;
  const marge = { haut: 12, bas: 44, gauche: 32, droite: 8 };
  const max = Math.max(1, ...semaines.flatMap((s) => [s.faites, s.prevues]));
  const pas = max <= 5 ? 1 : max <= 12 ? 2 : 5;
  const haut = Math.ceil(max / pas) * pas;
  const zoneH = hauteur - marge.haut - marge.bas;
  const zoneL = largeur - marge.gauche - marge.droite;
  const colonne = zoneL / semaines.length;
  const barre = Math.min(40, colonne * 0.6);
  const y = (v: number) => marge.haut + zoneH - (v / haut) * zoneH;
  const graduations = Array.from({ length: haut / pas + 1 }, (_, i) => i * pas);
  const derniere = semaines.length - 1;

  return (
    <figure className="graphique-semaines">
      <svg
        viewBox={`0 0 ${largeur} ${hauteur}`}
        role="img"
        aria-labelledby="titre-semaines"
        className="svg-semaines"
      >
        <defs>
          <pattern
            id="hachures-creuse"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill="var(--ambre)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="#fff" strokeWidth="2" strokeOpacity="0.55" />
          </pattern>
        </defs>
        {graduations.map((g) => (
          <g key={g}>
            <line
              x1={marge.gauche}
              x2={largeur - marge.droite}
              y1={y(g)}
              y2={y(g)}
              className="grille"
            />
            <text x={marge.gauche - 6} y={y(g) + 4} textAnchor="end" className="axe-texte">
              {g}
            </text>
          </g>
        ))}
        {semaines.map((s, i) => {
          const cx = marge.gauche + colonne * i + colonne / 2;
          const h = Math.max(0, y(0) - y(s.faites));
          return (
            <g key={s.debut} className="semaine" tabIndex={0} aria-label={libelleBarre(s)}>
              <title>{libelleBarre(s)}</title>
              {/* Zone de survol plus grande que la barre. */}
              <rect
                x={cx - colonne / 2}
                y={marge.haut}
                width={colonne}
                height={zoneH}
                className="cible"
              />
              {h > 0 && (
                <path
                  d={barreArrondie(cx - barre / 2, y(s.faites), barre, h, 4)}
                  fill={s.creuse ? "url(#hachures-creuse)" : "var(--vert)"}
                  className={s.creuse ? "barre barre-creuse" : "barre"}
                />
              )}
              {s.prevues > 0 && (
                <line
                  x1={cx - barre / 2 - 4}
                  x2={cx + barre / 2 + 4}
                  y1={y(s.prevues)}
                  y2={y(s.prevues)}
                  className="trait-prevu"
                />
              )}
              <text x={cx} y={hauteur - marge.bas + 16} textAnchor="middle" className="axe-texte">
                {court(s.debut)}
              </text>
              {(s.creuse || i === derniere) && (
                <text
                  x={cx}
                  y={hauteur - marge.bas + 32}
                  textAnchor="middle"
                  className={s.creuse ? "axe-texte axe-note" : "axe-texte axe-en-cours"}
                >
                  {s.creuse ? t(`${P}.creuse`) : t(`${P}.enCours`)}
                </text>
              )}
            </g>
          );
        })}
        <line x1={marge.gauche} x2={largeur - marge.droite} y1={y(0)} y2={y(0)} className="axe" />
      </svg>
      <figcaption className="legende">
        <span>
          <span className="pastille pastille-faits" aria-hidden="true" /> {t(`${P}.legendeFaites`)}
        </span>
        <span>
          <span className="pastille pastille-creuse" aria-hidden="true" /> {t(`${P}.legendeCreuse`)}
        </span>
        <span>
          <span className="pastille pastille-prevu" aria-hidden="true" /> {t(`${P}.legendePrevus`)}
        </span>
      </figcaption>
    </figure>
  );
}

/** Rectangle aux coins hauts arrondis, posé sur l'axe. */
function barreArrondie(x: number, y: number, l: number, h: number, r: number): string {
  const rr = Math.min(r, h, l / 2);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + l - rr} Q${x + l},${y} ${x + l},${y + rr} V${y + h} Z`;
}

function TableauSemaines({ semaines }: { semaines: SemaineProgres[] }) {
  return (
    <details className="tableau-detail">
      <summary>{t(`${P}.tableau`)}</summary>
      <table className="tableau-progres" aria-label={t(`${P}.tableau`)}>
        <thead>
          <tr>
            <th scope="col">{t(`${P}.colSemaine`)}</th>
            <th scope="col">{t(`${P}.colFaites`)}</th>
            <th scope="col">{t(`${P}.colPrevues`)}</th>
            <th scope="col">{t(`${P}.colTaux`)}</th>
          </tr>
        </thead>
        <tbody>
          {semaines.map((s) => (
            <tr key={s.debut} className={s.creuse ? "ligne-creuse" : undefined}>
              <th scope="row">
                {jourFr(s.debut)}
                {s.creuse && ` (${t(`${P}.creuse`)})`}
              </th>
              <td>{s.faites}</td>
              <td>{s.prevues}</td>
              <td>{s.taux === null ? "—" : pourcent(s.taux)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function Scores({ scores, semaines }: { scores: ScoreDansLeTemps[]; semaines: SemaineProgres[] }) {
  if (scores.length === 0) return <p className="discret">{t(`${P}.scoresAucun`)}</p>;
  return (
    <>
      <p className="aide">{t(`${P}.scoresAide`)}</p>
      <table className="tableau-progres tableau-scores" aria-label={t(`${P}.scores`)}>
        <thead>
          <tr>
            <th scope="col">{t(`${P}.colExercice`)}</th>
            <th scope="col">{t(`${P}.colNiveau`)}</th>
            <th scope="col">{t(`${P}.colMoyenne`)}</th>
            <th scope="col">{t(`${P}.colEvolution`)}</th>
            <th scope="col">{t(`${P}.colNombre`)}</th>
          </tr>
        </thead>
        <tbody>
          {scores.map((s) => {
            const valeurs = s.parSemaine
              .map(
                (v, i) =>
                  `${court(semaines[i]?.debut ?? "")} ${v === null ? t(`${P}.pasDeScore`) : pourcent(v)}`,
              )
              .join(", ");
            return (
              <tr key={`${s.exerciceId}-${s.niveau}`}>
                <th scope="row">{s.titre}</th>
                <td>{t(`${P}.niveau`, { niveau: s.niveau })}</td>
                <td>{pourcent(s.moyenne)}</td>
                <td>
                  <Evolution valeurs={s.parSemaine} libelle={t(`${P}.evolution`, { valeurs })} />
                </td>
                <td>{s.nombre}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

/** Petite courbe du score moyen semaine après semaine (0 à 100 %), points sur les semaines notées. */
function Evolution({ valeurs, libelle }: { valeurs: (number | null)[]; libelle: string }) {
  const l = 140;
  const h = 36;
  const x = (i: number) =>
    valeurs.length <= 1 ? l / 2 : 6 + (i * (l - 12)) / (valeurs.length - 1);
  const y = (v: number) => 4 + (1 - v) * (h - 8);
  const points = valeurs.flatMap((v, i) => (v === null ? [] : [{ x: x(i), y: y(v) }]));
  return (
    <svg
      viewBox={`0 0 ${l} ${h}`}
      width={l}
      height={h}
      role="img"
      aria-label={libelle}
      className="svg-evolution"
    >
      <title>{libelle}</title>
      <line x1="0" x2={l} y1={y(0)} y2={y(0)} className="grille" />
      {points.length > 1 && (
        <polyline
          points={points.map((p) => `${p.x},${p.y}`).join(" ")}
          className="ligne-evolution"
        />
      )}
      {points.map((p) => (
        <circle key={`${p.x}`} cx={p.x} cy={p.y} r="4" className="point-evolution" />
      ))}
    </svg>
  );
}
