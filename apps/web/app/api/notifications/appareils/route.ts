import { NextResponse } from "next/server";
import { appareilSchema } from "@app/shared";
import { enregistrerAppareil, retirerAppareil } from "@/lib/serveur/notifications/preferences";
import { lireCorps, routeProtegee } from "@/lib/serveur/routes";

// Téléphone qui reçoit les notifications push (jeton Expo) du compte connecté.
export const POST = routeProtegee(async ({ req, db, utilisateur }) => {
  const { jeton } = await lireCorps(req, appareilSchema);
  await enregistrerAppareil(db, utilisateur, jeton);
  return new NextResponse(null, { status: 204 });
});

export const DELETE = routeProtegee(async ({ req, db, utilisateur }) => {
  const { jeton } = await lireCorps(req, appareilSchema);
  await retirerAppareil(db, utilisateur, jeton);
  return new NextResponse(null, { status: 204 });
});
