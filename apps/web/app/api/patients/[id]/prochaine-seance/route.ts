import { NextResponse } from "next/server";
import { prochaineSeanceSchema } from "@app/shared";
import { modifierProchaineSeance } from "@/lib/serveur/prochaine-seance";
import { lireCorps, param, routeProtegee } from "@/lib/serveur/routes";

// Date de la prochaine séance : { date: "AAAA-MM-JJ" } ou { date: null } pour l'effacer.
export const PUT = routeProtegee(async ({ req, db, utilisateur, params }) => {
  const { date } = await lireCorps(req, prochaineSeanceSchema);
  return NextResponse.json(
    await modifierProchaineSeance(db, utilisateur, param(params, "id"), date),
  );
});
