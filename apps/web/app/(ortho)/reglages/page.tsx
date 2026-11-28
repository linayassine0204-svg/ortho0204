import { t } from "@app/shared";
import { FormulairePreferences } from "@/components/notifications/FormulairePreferences";
import { ReglagesCabinet } from "@/components/reglages/ReglagesCabinet";
import { db } from "@/lib/serveur/db";
import { lireReglages, listerReponsesRapides } from "@/lib/serveur/messagerie";
import { lirePreferences } from "@/lib/serveur/notifications/preferences";
import { orthoConnecte } from "@/lib/serveur/session-page";

// Réglages du cabinet : messagerie (interrupteur, horaires de réponse) et réponses rapides.
export default async function ReglagesPage() {
  const utilisateur = await orthoConnecte();
  const [reglages, reponses, preferences] = await Promise.all([
    lireReglages(db(), utilisateur),
    listerReponsesRapides(db(), utilisateur),
    lirePreferences(db(), utilisateur.id),
  ]);
  return (
    <main className="contenu">
      <h1>{t("web.reglages.titre")}</h1>
      <ReglagesCabinet initial={reglages} reponsesInitiales={reponses} />
      {/* Préférences personnelles (chaque orthophoniste règle les siennes). */}
      <div className="reglages reglages-personnels">
        <FormulairePreferences initial={preferences} variante="ortho" />
      </div>
    </main>
  );
}
