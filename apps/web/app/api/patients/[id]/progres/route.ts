import { NextResponse } from "next/server";
import { periodeProgresSchema } from "@app/shared";
import { erreurs } from "@/lib/serveur/erreurs";
import { lireProgres } from "@/lib/serveur/progres";
import { param, routeProtegee } from "@/lib/serveur/routes";

// Progrès à la maison sur 4, 6 ou 12 semaines (?semaines=, 6 par défaut), et alerte.
export const GET = routeProtegee(async ({ req, db, utilisateur, params }) => {
  const semaines = periodeProgresSchema.safeParse(req.nextUrl.searchParams.get("semaines"));
  if (!semaines.success) throw erreurs.donneesInvalides();
  return NextResponse.json(await lireProgres(db, utilisateur, param(params, "id"), semaines.data));
});
