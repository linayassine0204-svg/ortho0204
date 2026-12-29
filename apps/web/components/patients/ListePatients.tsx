"use client";

import Link from "next/link";
import { useState } from "react";
import { patientCorrespond, t } from "@app/shared";

export interface PatientCarte {
  id: string;
  prenom: string;
  nom: string;
  /** « 7 ans · 12/03/2019 », déjà formaté. */
  ageEtNaissance: string;
  pathologies: { id: string; nom: string; slug: string }[];
  /** Jours sans exercice à la maison, si l'alerte est levée. */
  alerteJours: number | null;
}

/**
 * Liste des patients du cabinet : la liste se filtre dès la première lettre tapée
 * (prénom ou nom), et par pathologie. Tout est déjà chargé : aucun appel au serveur.
 */
export function ListePatients({
  patients,
  categories,
  initial,
}: {
  patients: PatientCarte[];
  categories: { id: string; nom: string; slug: string }[];
  initial: { q: string; pathologie: string };
}) {
  const [q, setQ] = useState(initial.q);
  const [pathologie, setPathologie] = useState(initial.pathologie);
  const visibles = patients.filter(
    (p) =>
      patientCorrespond(p, q) && (!pathologie || p.pathologies.some((c) => c.slug === pathologie)),
  );
  const filtreActif = Boolean(q.trim() || pathologie);

  return (
    <>
      <form className="recherche" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="champ">
          <span>{t("web.patients.recherche")}</span>
          <input
            type="search"
            name="q"
            autoComplete="off"
            autoFocus
            value={q}
            onChange={(e) => setQ(e.currentTarget.value)}
            placeholder={t("web.patients.rechercheAide")}
          />
        </label>
        <label className="champ">
          <span>{t("web.patients.filtrePathologie")}</span>
          <select
            name="pathologie"
            value={pathologie}
            onChange={(e) => setPathologie(e.currentTarget.value)}
          >
            <option value="">{t("web.patients.toutes")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.nom}
              </option>
            ))}
          </select>
        </label>
        <div className="recherche-actions">
          {filtreActif && (
            <button
              type="button"
              className="bouton-lien"
              onClick={() => {
                setQ("");
                setPathologie("");
              }}
            >
              {t("web.patients.effacer")}
            </button>
          )}
        </div>
      </form>

      <p className="visuellement-cache" role="status">
        {visibles.length === 1
          ? t("web.patients.resultat")
          : t("web.patients.resultats", { n: visibles.length })}
      </p>

      {visibles.length === 0 ? (
        <p className="carte">
          {filtreActif ? t("web.patients.aucunResultat") : t("web.patients.aucun")}
        </p>
      ) : (
        <ul className="liste-patients">
          {visibles.map((p) => (
            <li key={p.id}>
              <Link href={`/patients/${p.id}/fiche`} className="carte-patient">
                <span className="patient-nom">
                  {p.prenom} {p.nom}
                </span>
                <span className="patient-age">{p.ageEtNaissance}</span>
                {p.alerteJours !== null && (
                  <span className="badge-alerte">
                    <span aria-hidden="true">⚠ </span>
                    {t("web.progres.alerteListe", { jours: p.alerteJours })}
                  </span>
                )}
                {p.pathologies.length > 0 && (
                  <span className="etiquettes">
                    {p.pathologies.map((c) => (
                      <span key={c.id} className="etiquette">
                        {c.nom}
                      </span>
                    ))}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
