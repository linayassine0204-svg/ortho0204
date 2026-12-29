import { NextResponse } from "next/server";
import { semaineAgendaSchema } from "@app/shared";
import { erreurs } from "@/lib/serveur/erreurs";
import { lireAgenda } from "@/lib/serveur/rendez-vous";
import { routeProtegee } from "@/lib/serveur/routes";

// Agenda de la semaine de l'orthophoniste connecté (?semaine=AAAA-MM-JJ, un jour de la semaine).
export const GET = routeProtegee(async ({ req, db, utilisateur }) => {
  const lu = semaineAgendaSchema.safeParse({
    semaine: req.nextUrl.searchParams.get("semaine") ?? undefined,
  });
  if (!lu.success) throw erreurs.donneesInvalides();
  return NextResponse.json(await lireAgenda(db, utilisateur, lu.data.semaine));
});
