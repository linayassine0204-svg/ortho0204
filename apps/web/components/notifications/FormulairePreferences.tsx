"use client";

import { useState, type FormEvent } from "react";
import { JOURS, t, type Jour, type Preferences } from "@app/shared";
import { Message } from "@/components/Message";
import { envoyerJson } from "@/lib/client/api";

const N = "web.notifications";
const HEURES = Array.from({ length: 29 }, (_, i) => {
  const minutes = 7 * 60 + i * 30; // de 07:00 à 21:00, toutes les 30 minutes
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});

/**
 * Préférences de notification du compte connecté.
 * - orthophoniste : e-mails, alerte d'inactivité ;
 * - famille : rappel d'exercices (jours, heure), nouveau conseil, nouveau message, e-mails.
 * « Tout couper » arrête tout.
 */
export function FormulairePreferences({
  initial,
  variante,
}: {
  initial: Preferences;
  variante: "ortho" | "famille";
}) {
  const [p, setP] = useState(initial);
  const [etat, setEtat] = useState<{ type: "erreur" | "succes"; texte: string } | null>(null);
  const changer = (partiel: Partial<Preferences>) => {
    setP((v) => ({ ...v, ...partiel }));
    setEtat(null);
  };
  const basculerJour = (j: Jour) =>
    changer({
      rappelJours: p.rappelJours.includes(j)
        ? p.rappelJours.filter((x) => x !== j)
        : JOURS.filter((x) => x === j || p.rappelJours.includes(x)),
    });

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    const corps =
      variante === "ortho"
        ? { toutCouper: p.toutCouper, emails: p.emails, alertesInactivite: p.alertesInactivite }
        : {
            toutCouper: p.toutCouper,
            rappelJours: p.rappelJours,
            rappelHeure: p.rappelJours.length > 0 ? (p.rappelHeure ?? "18:00") : p.rappelHeure,
            pushConseils: p.pushConseils,
            pushMessages: p.pushMessages,
            emails: p.emails,
          };
    const r = await envoyerJson<{ preferences: Preferences }>(
      "/api/notifications/preferences",
      corps,
      "PUT",
    );
    if (!r.ok) return setEtat({ type: "erreur", texte: r.message });
    setP(r.donnees.preferences);
    setEtat({ type: "succes", texte: t(`${N}.enregistre`) });
  }

  const coupe = p.toutCouper;
  return (
    <form
      className="carte preferences-notifications"
      onSubmit={enregistrer}
      aria-labelledby="titre-notifications"
    >
      <h2 id="titre-notifications">{t(`${N}.titre`)}</h2>
      <p className="aide">{t(`${N}.aide`)}</p>
      <label className="choix">
        <input
          type="checkbox"
          checked={coupe}
          onChange={(e) => changer({ toutCouper: e.currentTarget.checked })}
        />
        {t(`${N}.toutCouper`)}
      </label>
      <fieldset disabled={coupe} className="groupe-preferences">
        <legend className="visuellement-cache">{t(`${N}.titre`)}</legend>
        {variante === "famille" && (
          <>
            <fieldset className="jours">
              <legend>{t(`${N}.jours`)}</legend>
              {JOURS.map((j) => (
                <label key={j} className={`case-jour ${p.rappelJours.includes(j) ? "actif" : ""}`}>
                  <input
                    type="checkbox"
                    checked={p.rappelJours.includes(j)}
                    onChange={() => basculerJour(j)}
                    aria-label={t(`web.programme.joursLongs.${j}`)}
                  />
                  <span aria-hidden="true">{t(`web.programme.joursCourts.${j}`)}</span>
                </label>
              ))}
            </fieldset>
            {p.rappelJours.length === 0 ? (
              <p className="aide">{t(`${N}.sansRappel`)}</p>
            ) : (
              <label className="champ champ-court">
                <span>{t(`${N}.heure`)}</span>
                <select
                  value={p.rappelHeure ?? "18:00"}
                  onChange={(e) => changer({ rappelHeure: e.currentTarget.value })}
                >
                  {HEURES.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="choix">
              <input
                type="checkbox"
                checked={p.pushConseils}
                onChange={(e) => changer({ pushConseils: e.currentTarget.checked })}
              />
              {t(`${N}.conseils`)}
            </label>
            <label className="choix">
              <input
                type="checkbox"
                checked={p.pushMessages}
                onChange={(e) => changer({ pushMessages: e.currentTarget.checked })}
              />
              {t(`${N}.messages`)}
            </label>
          </>
        )}
        <label className="choix">
          <input
            type="checkbox"
            checked={p.emails}
            onChange={(e) => changer({ emails: e.currentTarget.checked })}
          />
          {t(`${N}.emails`)}
        </label>
        {variante === "ortho" && (
          <label className="choix">
            <input
              type="checkbox"
              checked={p.alertesInactivite}
              onChange={(e) => changer({ alertesInactivite: e.currentTarget.checked })}
            />
            {t(`${N}.alertes`)}
          </label>
        )}
      </fieldset>
      <button type="submit">{t(`${N}.enregistrer`)}</button>
      {etat && <Message type={etat.type} texte={etat.texte} />}
    </form>
  );
}
