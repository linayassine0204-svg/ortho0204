import { afterAll, beforeAll, describe, expect, it } from "vitest";
// Seed de démonstration (données fictives), importé directement : il ne fait pas partie du paquet.
import { seed } from "../../../packages/db/src/seed/seed.ts";
import { jourLocal, lundiDe } from "@app/shared";
import { GET as progres } from "@/app/api/patients/[id]/progres/route";
import { PUT as reglages } from "@/app/api/cabinet/reglages/route";
import { db } from "@/lib/serveur/db";
import { alertesInactivite } from "@/lib/serveur/progres";
import { appeler, creerCabinet, creerCompte, jetonMobile, jetonWeb, MOT_DE_PASSE } from "./outils";

// Progrès à la maison, sur les données FICTIVES du seed : alerte pour Tom (plus rien depuis
// 11 jours), barres par semaine de Léa, patient sans programme, droits, réglage de l'alerte.

let ids: Awaited<ReturnType<typeof seed>>;
let cookieOrtho: string;

const lire = (patientId: string, auth: { cookie?: string; bearer?: string }, semaines?: string) =>
  appeler(progres, {
    ...auth,
    params: { id: patientId },
    url: `http://localhost:3000/api/test${semaines ? `?semaines=${semaines}` : ""}`,
  });

beforeAll(async () => {
  ids = await seed(db(), { motDePasse: MOT_DE_PASSE });
  cookieOrtho = await jetonWeb(ids.orthoId);
});
afterAll(() => db().$disconnect());

describe("alerte d'inactivité", () => {
  it("Tom (rien depuis 11 jours) : l'alerte apparaît ; Léa et Paul : non", async () => {
    const alertes = await alertesInactivite(db(), ids.cabinetId, Object.values(ids.patients));
    expect(alertes.get(ids.patients.tom)).toEqual({ alerte: true, jours: 11 });
    expect(alertes.get(ids.patients.lea)?.alerte).toBe(false);
    // Paul n'a pas de programme envoyé : rien n'était attendu, pas d'alerte.
    expect(alertes.get(ids.patients.adulte)).toEqual({ alerte: false, jours: null });

    const r = await lire(ids.patients.tom, { cookie: cookieOrtho });
    expect(r.corps.alerte).toEqual({ alerte: true, jours: 11 });
  });

  it("le nombre de jours se règle pour le cabinet", async () => {
    const regler = (joursAlerteInactivite: number) =>
      appeler(reglages, { cookie: cookieOrtho, methode: "PUT", corps: { joursAlerteInactivite } });
    expect((await regler(12)).corps.reglages.joursAlerteInactivite).toBe(12);
    expect(
      (await alertesInactivite(db(), ids.cabinetId, [ids.patients.tom])).get(ids.patients.tom)
        ?.alerte,
    ).toBe(false);
    await regler(5);
    expect(
      (await alertesInactivite(db(), ids.cabinetId, [ids.patients.tom])).get(ids.patients.tom)
        ?.alerte,
    ).toBe(true);
    expect((await regler(0)).status).toBe(400);
    await regler(10);
  });
});

describe("Léa : exercices faits par semaine", () => {
  it("les barres correspondent aux réalisations du seed", async () => {
    const r = await lire(ids.patients.lea, { cookie: cookieOrtho }, "6");
    expect(r.status).toBe(200);
    const { semaines } = r.corps.progres as {
      semaines: { debut: string; fin: string; faites: number; prevues: number; creuse: boolean }[];
    };
    expect(semaines).toHaveLength(6);

    // Recompte direct dans la base : exercices FAITS, par semaine, jusqu'à hier.
    const aujourdhui = jourLocal(new Date()).date;
    const faits = await db().realisation.findMany({
      where: { fait: true, element: { programme: { patientId: ids.patients.lea } } },
      select: { date: true },
    });
    const parLundi = new Map<string, number>();
    for (const f of faits) {
      const jour = jourLocal(f.date).date;
      if (jour >= aujourdhui) continue;
      parLundi.set(lundiDe(jour), (parLundi.get(lundiDe(jour)) ?? 0) + 1);
    }
    expect(semaines.map((s) => s.faites)).toEqual(semaines.map((s) => parLundi.get(s.debut) ?? 0));
    expect(semaines.reduce((t, s) => t + s.faites, 0)).toBeGreaterThan(0);

    // Programme de Léa : Rimes (lun, mer, ven) + Syllabes (mar, sam) = 5 par semaine pleine.
    for (const s of semaines.slice(0, -1)) expect(s.prevues).toBe(5);
    // Semaine creuse = moins de la moitié des exercices prévus.
    for (const s of semaines) expect(s.creuse).toBe(s.prevues > 0 && s.faites < s.prevues / 2);
  });

  it("chiffres clés et scores par exercice et par niveau", async () => {
    const { progres: p } = (await lire(ids.patients.lea, { cookie: cookieOrtho }, "4")).corps;
    expect(p.periode.semaines).toBe(4);
    expect(p.taux).toBeGreaterThan(0);
    expect(p.taux).toBeLessThanOrEqual(1);
    expect(p.ressentiMoyen).toBeGreaterThanOrEqual(1);
    expect(p.ressentiMoyen).toBeLessThanOrEqual(3);
    // Rimes a un score « sur 10 » dans le seed.
    expect(p.scores.length).toBeGreaterThan(0);
    expect(p.scores[0].parSemaine).toHaveLength(4);
  });
});

describe("patient sans données, période, droits", () => {
  it("Paul (sans programme) : rien à afficher, aucun chiffre inventé", async () => {
    const r = await lire(ids.patients.adulte, { cookie: cookieOrtho });
    expect(r.corps.programmeEnvoye).toBe(false);
    expect(r.corps.progres).toMatchObject({
      faites: 0,
      prevues: 0,
      taux: null,
      ressentiMoyen: null,
    });
  });

  it("période : 4, 6 ou 12 semaines ; autre valeur refusée", async () => {
    expect(
      (await lire(ids.patients.lea, { cookie: cookieOrtho }, "12")).corps.progres.semaines,
    ).toHaveLength(12);
    expect(
      (await lire(ids.patients.lea, { cookie: cookieOrtho })).corps.progres.semaines,
    ).toHaveLength(6);
    expect((await lire(ids.patients.lea, { cookie: cookieOrtho }, "5")).status).toBe(400);
  });

  it("lecture journalisée ; autre cabinet : 404 ; parent relié et consentant : autorisé", async () => {
    const avant = await db().journalAcces.count({
      where: { patientId: ids.patients.lea, section: "progres" },
    });
    await lire(ids.patients.lea, { cookie: cookieOrtho });
    expect(
      await db().journalAcces.count({ where: { patientId: ids.patients.lea, section: "progres" } }),
    ).toBe(avant + 1);

    const autre = await creerCabinet();
    const cookieAutre = await jetonWeb((await creerCompte("ORTHO", autre.id)).id);
    expect((await lire(ids.patients.lea, { cookie: cookieAutre })).status).toBe(404);

    // CLAUDE.md : le parent voit la progression de son enfant (pas celle d'un autre).
    const bearer = await jetonMobile(ids.parents.lea);
    expect((await lire(ids.patients.lea, { bearer })).status).toBe(200);
    expect((await lire(ids.patients.tom, { bearer })).status).toBe(404);
  });
});
