"use client";

import { useState, type FormEvent } from "react";
import { t } from "@app/shared";
import { Message } from "@/components/Message";
import { envoyerJson } from "@/lib/client/api";

const R = "web.reglages";

type Etat = { type: "erreur" | "succes"; texte: string } | null;

/** Interrupteur de messagerie et horaires de réponse du cabinet. */
export function ReglagesCabinet({
  initial,
}: {
  initial: {
    messagerieActivee: boolean;
    horairesReponse: string | null;
    joursAlerteInactivite: number;
  };
}) {
  const [active, setActive] = useState(initial.messagerieActivee);
  const [horaires, setHoraires] = useState(initial.horairesReponse ?? "");
  const [joursAlerte, setJoursAlerte] = useState(String(initial.joursAlerteInactivite));
  const [etat, setEtat] = useState<Etat>(null);

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    const r = await envoyerJson<{ reglages: typeof initial }>(
      "/api/cabinet/reglages",
      {
        messagerieActivee: active,
        horairesReponse: horaires,
        joursAlerteInactivite: Number(joursAlerte),
      },
      "PUT",
    );
    setEtat(
      r.ok ? { type: "succes", texte: t(`${R}.enregistre`) } : { type: "erreur", texte: r.message },
    );
  }

  return (
    <div className="reglages">
      <form className="carte" onSubmit={enregistrer} aria-labelledby="titre-messagerie">
        <h2 id="titre-messagerie">{t(`${R}.messagerie`)}</h2>
        <label className="choix">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.currentTarget.checked)}
          />
          {t(`${R}.messagerieCase`)}
        </label>
        <p className="aide">{t(`${R}.messagerieAide`)}</p>
        <label className="champ">
          <span>{t(`${R}.horaires`)}</span>
          <input
            type="text"
            maxLength={300}
            value={horaires}
            placeholder={t(`${R}.horairesAide`)}
            onChange={(e) => setHoraires(e.currentTarget.value)}
          />
        </label>
        <h2>{t(`${R}.alerte`)}</h2>
        <label className="champ champ-court">
          <span>{t(`${R}.joursAlerte`)}</span>
          <input
            type="number"
            min={1}
            max={90}
            required
            inputMode="numeric"
            value={joursAlerte}
            onChange={(e) => setJoursAlerte(e.currentTarget.value)}
          />
        </label>
        <p className="aide">{t(`${R}.joursAlerteAide`)}</p>
        <button type="submit">{t(`${R}.enregistrer`)}</button>
        {etat && <Message type={etat.type} texte={etat.texte} />}
      </form>
    </div>
  );
}
