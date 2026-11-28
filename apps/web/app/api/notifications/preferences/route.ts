import { NextResponse } from "next/server";
import { preferencesSchema } from "@app/shared";
import { lirePreferences, modifierPreferences } from "@/lib/serveur/notifications/preferences";
import { lireCorps, routeProtegee } from "@/lib/serveur/routes";

// Préférences de notification du compte connecté (chacun ne règle que les siennes).
export const GET = routeProtegee(async ({ db, utilisateur }) => {
  return NextResponse.json({ preferences: await lirePreferences(db, utilisateur.id) });
});

export const PUT = routeProtegee(async ({ req, db, utilisateur }) => {
  const donnees = await lireCorps(req, preferencesSchema);
  return NextResponse.json({ preferences: await modifierPreferences(db, utilisateur, donnees) });
});
