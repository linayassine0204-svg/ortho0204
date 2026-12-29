import { NextResponse } from "next/server";
import { deplacerRendezVousSchema } from "@app/shared";
import { deplacerRendezVous, supprimerRendezVous } from "@/lib/serveur/rendez-vous";
import { lireCorps, param, routeProtegee } from "@/lib/serveur/routes";

// Déplacer un rendez-vous : { date, heure, dureeMinutes }.
export const PATCH = routeProtegee(async ({ req, db, utilisateur, params }) => {
  const creneau = await lireCorps(req, deplacerRendezVousSchema);
  return NextResponse.json(await deplacerRendezVous(db, utilisateur, param(params, "id"), creneau));
});

export const DELETE = routeProtegee(async ({ db, utilisateur, params }) => {
  return NextResponse.json(await supprimerRendezVous(db, utilisateur, param(params, "id")));
});
