import { NextResponse } from "next/server";
import { nouveauRendezVousSchema } from "@app/shared";
import { creerRendezVous } from "@/lib/serveur/rendez-vous";
import { lireCorps, routeProtegee } from "@/lib/serveur/routes";

// Prendre un rendez-vous : { patientId, date, heure, dureeMinutes }.
export const POST = routeProtegee(async ({ req, db, utilisateur }) => {
  const { patientId, ...creneau } = await lireCorps(req, nouveauRendezVousSchema);
  return NextResponse.json(await creerRendezVous(db, utilisateur, patientId, creneau), {
    status: 201,
  });
});
