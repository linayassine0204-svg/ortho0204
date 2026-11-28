import type { ReactNode } from "react";
import { Coquille } from "@/components/Coquille";
import { BandeauAlerte } from "@/components/progres/BandeauAlerte";
import { db } from "@/lib/serveur/db";
import { patientDePage } from "@/lib/serveur/dossier-page";
import { alertesInactivite } from "@/lib/serveur/progres";

// Dossier patient : le menu de gauche affiche ses sous-parties sous son nom.
// (La lecture est journalisée par chaque sous-partie, pas ici.)
export default async function DossierLayout({ children, params }: LayoutProps<"/patients/[id]">) {
  const { id } = await params;
  const { patient, utilisateur } = await patientDePage(id);
  // Alerte d'inactivité, visible dans toutes les sous-parties du dossier.
  const alerte = (await alertesInactivite(db(), utilisateur.cabinetId, [id])).get(id);
  return (
    <Coquille patient={patient}>
      {alerte?.alerte && alerte.jours !== null && (
        <BandeauAlerte patientId={id} jours={alerte.jours} />
      )}
      {children as ReactNode}
    </Coquille>
  );
}
