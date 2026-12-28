import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jourLocal } from "@app/shared";
import { PUT as fixer } from "@/app/api/patients/[id]/prochaine-seance/route";
import { GET as brouillon } from "@/app/api/patients/[id]/programme/route";
import { POST as ajouter } from "@/app/api/patients/[id]/programme/elements/route";
import { POST as envoyer } from "@/app/api/patients/[id]/programme/envoi/route";
import { GET as semaine } from "@/app/api/patients/[id]/programme/semaine/route";
import { GET as preparation } from "@/app/api/patients/[id]/preparation/route";
import { POST as terminer } from "@/app/api/patients/[id]/seances/[seanceId]/terminer/route";
import { db } from "@/lib/serveur/db";
import {
  appeler,
  creerCabinet,
  creerCompte,
  creerPatient,
  jetonMobile,
  jetonWeb,
  unique,
} from "./outils";

// Prochaine séance : fixée par l'orthophoniste (écran Programme, fin de séance),
// recopiée dans la version envoyée (« à faire jusqu'au … »), lue par la famille.

let cabA: { id: string };
let cookieOrtho: string;
let cookieOrthoB: string;
let exercice: string;

const aujourdhui = () => jourLocal(new Date()).date;
function dans(jours: number): string {
  const d = new Date(`${aujourdhui()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

async function famille() {
  const parent = await creerCompte("PARENT", cabA.id);
  const patient = await creerPatient(cabA.id, { tuteurIds: [parent.id] });
  return { patient, bearer: await jetonMobile(parent.id) };
}

const fixerDate = (
  patientId: string,
  date: string | null,
  auth: { cookie?: string; bearer?: string } = { cookie: cookieOrtho },
) => appeler(fixer, { ...auth, methode: "PUT", params: { id: patientId }, corps: { date } });

const dateEnBase = async (patientId: string) =>
  (await db().patient.findUniqueOrThrow({ where: { id: patientId } })).prochaineSeance
    ?.toISOString()
    .slice(0, 10) ?? null;

beforeAll(async () => {
  cabA = await creerCabinet();
  const cabB = await creerCabinet();
  cookieOrtho = await jetonWeb((await creerCompte("ORTHO", cabA.id)).id);
  cookieOrthoB = await jetonWeb((await creerCompte("ORTHO", cabB.id)).id);
  const categorie = await db().categorie.create({
    data: { nom: `Cat ${unique()}`, slug: `cat-${unique()}` },
  });
  exercice = (
    await db().exercice.create({
      data: {
        categorieId: categorie.id,
        titre: "Exercice fictif",
        description: "Fictif.",
        ageMin: 4,
        ageMax: 10,
        dureeMinutes: 10,
        materiel: [],
        apercuConsigne: "Consigne fictive.",
        niveaux: { create: [1, 2, 3].map((niveau) => ({ niveau, consigne: `Niveau ${niveau}` })) },
      },
    })
  ).id;
});
afterAll(() => db().$disconnect());

describe("prochaine séance : écran Programme", () => {
  it("l'orthophoniste fixe la date, la relit dans le brouillon, puis l'efface", async () => {
    const { patient } = await famille();
    const r = await fixerDate(patient.id, dans(14));
    expect(r.status).toBe(200);
    expect(r.corps).toEqual({ date: dans(14) });
    expect(await dateEnBase(patient.id)).toBe(dans(14));
    const b = await appeler(brouillon, { cookie: cookieOrtho, params: { id: patient.id } });
    expect(b.corps.prochaineSeance).toBe(dans(14));
    expect(b.corps.aujourdhui).toBe(aujourdhui());

    expect((await fixerDate(patient.id, null)).status).toBe(200);
    expect(await dateEnBase(patient.id)).toBeNull();
  });

  it("la modification est journalisée", async () => {
    const { patient } = await famille();
    await fixerDate(patient.id, dans(7));
    expect(
      await db().journalAcces.count({
        where: { patientId: patient.id, section: "programme", action: "MODIFICATION" },
      }),
    ).toBe(1);
  });

  it("ÉCHEC : date passée, aujourd'hui, à plus d'un an, ou mal écrite (400)", async () => {
    const { patient } = await famille();
    for (const date of [dans(-1), aujourdhui(), dans(400)]) {
      const r = await fixerDate(patient.id, date);
      expect(r.status).toBe(400);
      expect(r.corps.erreur.code).toBe("prochaine_seance_invalide");
    }
    expect((await fixerDate(patient.id, "31/12/2026")).status).toBe(400);
    expect(await dateEnBase(patient.id)).toBeNull();
  });

  it("ÉCHEC : un orthophoniste d'un autre cabinet ne la modifie pas (404)", async () => {
    const { patient } = await famille();
    expect((await fixerDate(patient.id, dans(7), { cookie: cookieOrthoB })).status).toBe(404);
    expect(await dateEnBase(patient.id)).toBeNull();
  });

  it("ÉCHEC : le parent ne la modifie pas (404)", async () => {
    const { patient, bearer } = await famille();
    expect((await fixerDate(patient.id, dans(7), { bearer })).status).toBe(404);
    expect(await dateEnBase(patient.id)).toBeNull();
  });
});

describe("prochaine séance : envoi à la famille", () => {
  it("recopiée dans la version envoyée ; la famille lit « jusqu'au … »", async () => {
    const { patient, bearer } = await famille();
    await appeler(ajouter, {
      cookie: cookieOrtho,
      params: { id: patient.id },
      corps: { exerciceId: exercice, niveau: 1 },
    });
    await fixerDate(patient.id, dans(21));
    const envoi = await appeler(envoyer, { cookie: cookieOrtho, params: { id: patient.id } });
    expect(envoi.corps.version.jusquAu).toBe(dans(21));
    const lu = await appeler(semaine, { bearer, params: { id: patient.id } });
    expect(lu.corps.programme.jusquAu).toBe(dans(21));

    // Changer la date après l'envoi : à renvoyer ; la famille garde l'ancienne date.
    await fixerDate(patient.id, dans(28));
    const b = await appeler(brouillon, { cookie: cookieOrtho, params: { id: patient.id } });
    expect(b.corps.modifieDepuisEnvoi).toBe(true);
    const encore = await appeler(semaine, { bearer, params: { id: patient.id } });
    expect(encore.corps.programme.jusquAu).toBe(dans(21));
  });

  it("sans date : la version est sans fin (null)", async () => {
    const { patient, bearer } = await famille();
    await appeler(ajouter, {
      cookie: cookieOrtho,
      params: { id: patient.id },
      corps: { exerciceId: exercice, niveau: 1 },
    });
    await appeler(envoyer, { cookie: cookieOrtho, params: { id: patient.id } });
    const lu = await appeler(semaine, { bearer, params: { id: patient.id } });
    expect(lu.corps.programme.jusquAu).toBeNull();
  });
});

describe("prochaine séance : fin de séance", () => {
  async function seanceOuverte(patientId: string) {
    const p = await appeler(preparation, { cookie: cookieOrtho, params: { id: patientId } });
    return p.corps.seance.id as string;
  }

  it("« Terminer la séance » enregistre aussi la prochaine séance", async () => {
    const { patient } = await famille();
    const seanceId = await seanceOuverte(patient.id);
    const r = await appeler(terminer, {
      cookie: cookieOrtho,
      params: { id: patient.id, seanceId },
      corps: { prochaineSeance: dans(14) },
    });
    expect(r.status).toBe(204);
    expect(await dateEnBase(patient.id)).toBe(dans(14));
    const p = await appeler(preparation, { cookie: cookieOrtho, params: { id: patient.id } });
    expect(p.corps.prochaineSeance).toBe(dans(14));
  });

  it("sans corps : la séance se termine, la date ne change pas", async () => {
    const { patient } = await famille();
    await fixerDate(patient.id, dans(7));
    const seanceId = await seanceOuverte(patient.id);
    const r = await appeler(terminer, {
      cookie: cookieOrtho,
      methode: "POST",
      params: { id: patient.id, seanceId },
    });
    expect(r.status).toBe(204);
    expect(await dateEnBase(patient.id)).toBe(dans(7));
  });

  it("ÉCHEC : date invalide → la séance n'est PAS terminée", async () => {
    const { patient } = await famille();
    const seanceId = await seanceOuverte(patient.id);
    const r = await appeler(terminer, {
      cookie: cookieOrtho,
      params: { id: patient.id, seanceId },
      corps: { prochaineSeance: dans(-3) },
    });
    expect(r.status).toBe(400);
    expect(
      (await db().seance.findUniqueOrThrow({ where: { id: seanceId } })).termineeLe,
    ).toBeNull();
  });
});
