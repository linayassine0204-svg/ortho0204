import Link from "next/link";
import { t } from "@app/shared";

/** Alerte d'inactivité en haut du dossier : un fait, sans interprétation. */
export function BandeauAlerte({ patientId, jours }: { patientId: string; jours: number }) {
  return (
    <p className="bandeau-alerte" role="status">
      <span aria-hidden="true">⚠ </span>
      {t("web.progres.alerte", { jours })}{" "}
      <Link href={`/patients/${encodeURIComponent(patientId)}/progres`}>
        {t("web.progres.voir")}
      </Link>
    </p>
  );
}
