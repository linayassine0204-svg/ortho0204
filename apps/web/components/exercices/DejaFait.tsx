"use client";

import { useEffect, useId, useRef, useState } from "react";
import { t, totalFois, type HistoriqueExercice } from "@app/shared";

const H = "web.historique";

/** « 2026-12-22 » → « 22/12 ». */
const jourCourt = (jour: string) => `${jour.slice(8, 10)}/${jour.slice(5, 7)}`;

/**
 * « Déjà fait N× » (ou « Jamais fait ») ; au survol ou au clavier, une bulle donne le
 * détail : séances, maison, niveau depuis quand, score moyen, ressentis.
 * La bulle est en position fixe : elle n'est pas coupée par un tableau qui défile.
 */
export function DejaFait({
  historique,
  titre,
  prenom,
}: {
  historique: HistoriqueExercice | undefined;
  titre: string;
  prenom: string;
}) {
  const id = useId();
  const bouton = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  // Bulle en position fixe : on la ferme si la page défile.
  useEffect(() => {
    if (!position) return;
    const fermerAuDefilement = () => setPosition(null);
    window.addEventListener("scroll", fermerAuDefilement, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", fermerAuDefilement, { capture: true });
  }, [position]);
  const total = totalFois(historique);
  if (!historique || total === 0) {
    return <span className="jamais-fait">{t(`${H}.jamaisFait`)}</span>;
  }
  const h = historique;

  const ouvrir = () => {
    const r = bouton.current?.getBoundingClientRect();
    if (r)
      setPosition({ x: Math.max(8, Math.min(r.left, window.innerWidth - 360)), y: r.bottom + 6 });
  };
  const fermer = () => setPosition(null);

  const lignes: [string, string][] = [
    [
      t(`${H}.enSeance`),
      h.seances > 0 && h.derniereSeance
        ? t(`${H}.fois`, { n: h.seances, jour: jourCourt(h.derniereSeance) })
        : t(`${H}.jamais`),
    ],
    [
      t(`${H}.aLaMaison`),
      h.maison > 0 && h.derniereMaison
        ? t(`${H}.fois`, { n: h.maison, jour: jourCourt(h.derniereMaison) })
        : t(`${H}.jamais`),
    ],
  ];
  if (h.niveau !== null && h.niveauDepuis) {
    lignes.push([
      t(`${H}.niveau`),
      t(`${H}.niveauDepuis`, { niveau: h.niveau, jour: jourCourt(h.niveauDepuis) }),
    ]);
  }
  if (h.scoreMoyen !== null && h.dernierScore) {
    lignes.push([
      t(`${H}.score`),
      t(`${H}.scoreValeur`, {
        pourcent: Math.round(h.scoreMoyen * 100),
        score: h.dernierScore.score,
        sur: h.dernierScore.sur,
      }),
    ]);
  }
  const ressentis = (["FACILE", "MOYEN", "DIFFICILE"] as const)
    .filter((r) => h.ressentis[r] > 0)
    .map((r) => t(`${H}.ressentis.${r}`, { n: h.ressentis[r] }));
  if (ressentis.length > 0) lignes.push([t(`${H}.ressenti`), ressentis.join(" · ")]);

  return (
    <span className="deja-fait" onMouseEnter={ouvrir} onMouseLeave={fermer}>
      <button
        ref={bouton}
        type="button"
        className="deja-fait-bouton"
        aria-describedby={id}
        aria-expanded={position !== null}
        onFocus={ouvrir}
        onBlur={fermer}
        onClick={() => (position ? fermer() : ouvrir())}
        onKeyDown={(e) => {
          if (e.key === "Escape") fermer();
        }}
      >
        {t(`${H}.dejaFait`, { n: total })}
      </button>
      <span
        id={id}
        role="tooltip"
        className="bulle-historique"
        hidden={position === null}
        style={position ? { left: position.x, top: position.y } : undefined}
      >
        <strong>{t(`${H}.titre`, { titre, prenom })}</strong>
        {lignes.map(([libelle, valeur]) => (
          <span key={libelle} className="bulle-historique-ligne">
            <span>{libelle}</span>
            <span>{valeur}</span>
          </span>
        ))}
      </span>
    </span>
  );
}
