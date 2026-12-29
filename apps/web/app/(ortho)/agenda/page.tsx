import { semaineAgendaSchema, t } from "@app/shared";
import { Agenda } from "@/components/agenda/Agenda";
import { Coquille } from "@/components/Coquille";
import { db } from "@/lib/serveur/db";
import { lireAgenda } from "@/lib/serveur/rendez-vous";
import { orthoConnecte } from "@/lib/serveur/session-page";

// Agenda de l'orthophoniste : la semaine, ses rendez-vous. Le prochain rendez-vous d'un
// patient est la fin de son programme à la maison.
export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  const utilisateur = await orthoConnecte();
  const brut = await searchParams;
  const lu = semaineAgendaSchema.safeParse({
    semaine: typeof brut.semaine === "string" ? brut.semaine : undefined,
  });
  const agenda = await lireAgenda(db(), utilisateur, lu.success ? lu.data.semaine : undefined);
  return (
    <Coquille>
      <main className="contenu contenu-agenda">
        <h1 className="visuellement-cache">{t("web.agenda.titre")}</h1>
        <Agenda initial={agenda} />
      </main>
    </Coquille>
  );
}
