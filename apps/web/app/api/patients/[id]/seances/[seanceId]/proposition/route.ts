import { NextResponse } from "next/server";
import { param, routeProtegee } from "@/lib/serveur/routes";
import { reproposer } from "@/lib/serveur/seances";

// « Proposer d'autres suggestions » : d'autres exercices que ceux affichés (règles simples).
// { elements, aucuneAutre } : aucuneAutre = plus aucun autre exercice possible.
export const POST = routeProtegee(async ({ db, utilisateur, params }) => {
  return NextResponse.json(
    await reproposer(db, utilisateur, param(params, "id"), param(params, "seanceId")),
  );
});
