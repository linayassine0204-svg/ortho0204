import { SEXES, t, type Sexe } from "@app/shared";

/** Sexe du patient : trois choix côte à côte (« Non précisé » par défaut). Champ `sexe`. */
export function ChoixSexe({ valeur = null }: { valeur?: Sexe | null }) {
  const choix: { v: Sexe | ""; libelle: string }[] = [
    ...SEXES.map((s) => ({ v: s, libelle: t(`web.fiche.sexes.${s}`) })),
    { v: "", libelle: t("web.fiche.sexes.NON_PRECISE") },
  ];
  return (
    <fieldset className="choix-segmente">
      <legend>{t("web.fiche.sexe")}</legend>
      <div className="segments">
        {choix.map((c) => (
          <label key={c.v || "aucun"} className="segment">
            <input type="radio" name="sexe" value={c.v} defaultChecked={(valeur ?? "") === c.v} />
            <span>{c.libelle}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
