import Link from "next/link";
import { t } from "@app/shared";
import { Coquille } from "@/components/Coquille";
import { ListePatients, type PatientCarte } from "@/components/patients/ListePatients";
import { dateFr, libelleAge } from "@/lib/format";
import { listerCategories } from "@/lib/serveur/categories";
import { db } from "@/lib/serveur/db";
import { ageEnAnnees, listerPatientsVisibles } from "@/lib/serveur/patients";
import { alertesInactivite } from "@/lib/serveur/progres";
import { orthoConnecte } from "@/lib/serveur/session-page";

// Liste des patients du cabinet. La recherche (prénom, nom) et le filtre par pathologie
// se font pendant la frappe, dans le navigateur ; l'adresse peut pré-remplir (?q=, ?pathologie=).
export default async function PatientsPage({ searchParams }: PageProps<"/patients">) {
  const utilisateur = await orthoConnecte();
  const brut = await searchParams;
  const [patients, categories] = await Promise.all([
    listerPatientsVisibles(db(), utilisateur),
    listerCategories(db()),
  ]);
  // Alertes d'inactivité (patients visibles seulement : droits déjà vérifiés ci-dessus).
  const alertes = await alertesInactivite(
    db(),
    utilisateur.cabinetId,
    patients.map((p) => p.id),
  );
  const cartes: PatientCarte[] = patients.flatMap((p) =>
    "consentementRequis" in p
      ? []
      : [
          {
            id: p.id,
            prenom: p.prenom,
            nom: p.nom ?? "",
            ageEtNaissance: `${libelleAge(ageEnAnnees(new Date(p.dateNaissance)))} · ${dateFr(p.dateNaissance)}`,
            pathologies: p.pathologies ?? [],
            alerteJours: alertes.get(p.id)?.alerte ? (alertes.get(p.id)?.jours ?? 0) : null,
          },
        ],
  );

  return (
    <Coquille>
      <main className="contenu">
        <div className="titre-ligne">
          <h1>{t("web.patients.titre")}</h1>
          <Link className="bouton bouton-ambre" href="/patients/nouveau">
            + {t("web.patients.nouveau")}
          </Link>
        </div>
        <ListePatients
          patients={cartes}
          categories={categories.map((c) => ({ id: c.id, nom: c.nom, slug: c.slug }))}
          initial={{
            q: typeof brut.q === "string" ? brut.q : "",
            pathologie: typeof brut.pathologie === "string" ? brut.pathologie : "",
          }}
        />
      </main>
    </Coquille>
  );
}
