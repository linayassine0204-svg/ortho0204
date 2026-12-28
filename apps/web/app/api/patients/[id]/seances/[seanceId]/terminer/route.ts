import { NextResponse } from "next/server";
import { finSeanceSchema } from "@app/shared";
import { lireCorpsFacultatif, param, routeProtegee } from "@/lib/serveur/routes";
import { terminerSeance } from "@/lib/serveur/seances";

// Fin de séance : ses notes et points à reprendre servent à préparer la suivante.
// Corps facultatif : { prochaineSeance: "AAAA-MM-JJ" | null }.
export const POST = routeProtegee(async ({ req, db, utilisateur, params }) => {
  const { prochaineSeance } = await lireCorpsFacultatif(req, finSeanceSchema);
  await terminerSeance(db, utilisateur, param(params, "id"), param(params, "seanceId"), {
    prochaineSeance,
  });
  return new NextResponse(null, { status: 204 });
});
