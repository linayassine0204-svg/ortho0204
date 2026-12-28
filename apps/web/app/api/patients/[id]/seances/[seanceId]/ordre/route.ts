import { NextResponse } from "next/server";
import { ordreSeanceSchema } from "@app/shared";
import { lireCorps, param, routeProtegee } from "@/lib/serveur/routes";
import { reordonnerSeance } from "@/lib/serveur/seances";

// Ordre du plan de séance (exercices retenus, tous, dans le nouvel ordre).
export const PUT = routeProtegee(async ({ req, db, utilisateur, params }) => {
  const { elementIds } = await lireCorps(req, ordreSeanceSchema);
  const elements = await reordonnerSeance(
    db,
    utilisateur,
    param(params, "id"),
    param(params, "seanceId"),
    elementIds,
  );
  return NextResponse.json({ elements });
});
