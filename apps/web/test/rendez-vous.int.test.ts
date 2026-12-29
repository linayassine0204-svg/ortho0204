import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jourLocal } from "@app/shared";
import { GET as agenda } from "@/app/api/agenda/route";
import { GET as preparation } from "@/app/api/patients/[id]/preparation/route";
import { GET as brouillon } from "@/app/api/patients/[id]/programme/route";
import { POST as ajouter } from "@/app/api/patients/[id]/programme/elements/route";
import { POST as envoyer } from "@/app/api/patients/[id]/programme/envoi/route";
import { GET as semaine } from "@/app/api/patients/[id]/programme/semaine/route";
import { POST as terminer } from "@/app/api/patients/[id]/seances/[seanceId]/terminer/route";
import { PATCH as deplacer, DELETE as supprimer } from "@/app/api/rendez-vous/[id]/route";
import { POST as creer } from "@/app/api/rendez-vous/route";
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

// Agenda : rendez-vous pris par l'orthophoniste. Le prochain rendez-vous d'un patient est
// la fin de son programme à la maison (« à faire jusqu'au … » pour la famille).

let cabA: { id: string };
let cookieOrthoB: string;
let exercice: string;

const aujourdhui = () => jourLocal(new Date()).date;
function dans(jours: number): string {
  const d = new Date(`${aujourdhui()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

/** Un orthophoniste du cabinet A, avec un agenda vide. */
async function ortho() {
  const compte = await creerCompte("ORTHO", cabA.id);
  return { id: compte.id, cookie: await jetonWeb(compte.id) };
}

async function famille() {
  const parent = await creerCompte("PARENT", cabA.id);
  const patient = await creerPatient(cabA.id, { tuteurIds: [parent.id] });
  return { patient, bearer: await jetonMobile(parent.id) };
}

const creneau = (date: string, heure = "17:00", dureeMinutes = 30) => ({
  date,
  heure,
  dureeMinutes,
});

const prendre = (
  cookie: string,
  patientId: string,
  c: { date: string; heure: string; dureeMinutes: number },
) => appeler(creer, { cookie, corps: { patientId, ...c } });

const lireAgenda = (auth: { cookie?: string; bearer?: string }, jour?: string) =>
  appeler(agenda, {
    ...auth,
    url: `http://localhost:3000/api/agenda${jour ? `?semaine=${jour}` : ""}`,
  });

beforeAll(async () => {
  cabA = await creerCabinet();
  const cabB = await creerCabinet();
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

describe("agenda : prendre, déplacer, supprimer", () => {
  it("l'orthophoniste prend un rendez-vous ; il est dans son agenda, à la bonne semaine", async () => {
    const o = await ortho();
    const { patient } = await famille();
    const r = await prendre(o.cookie, patient.id, creneau(dans(8), "09:30", 45));
    expect(r.status).toBe(201);
    expect(r.corps.rendezVous).toMatchObject({ date: dans(8), heure: "09:30", dureeMinutes: 45 });
    expect(r.corps.prochainRendezVous.id).toBe(r.corps.rendezVous.id);

    const a = await lireAgenda({ cookie: o.cookie }, dans(8));
    expect(a.status).toBe(200);
    expect(a.corps.jours).toHaveLength(7);
    expect(a.corps.jours).toContain(dans(8));
    expect(a.corps.rendezVous).toEqual([
      expect.objectContaining({ patientId: patient.id, heure: "09:30", prenom: patient.prenom }),
    ]);
    expect(a.corps.patients.map((p: { id: string }) => p.id)).toContain(patient.id);
    // Rien deux semaines avant.
    expect((await lireAgenda({ cookie: o.cookie }, dans(-6))).corps.rendezVous).toEqual([]);
  });

  it("déplacer puis supprimer ; chaque changement est journalisé", async () => {
    const o = await ortho();
    const { patient } = await famille();
    const id = (await prendre(o.cookie, patient.id, creneau(dans(5)))).corps.rendezVous.id;
    const d = await appeler(deplacer, {
      cookie: o.cookie,
      methode: "PATCH",
      params: { id },
      corps: creneau(dans(6), "10:15", 60),
    });
    expect(d.status).toBe(200);
    expect(d.corps.rendezVous).toMatchObject({ date: dans(6), heure: "10:15", dureeMinutes: 60 });
    const s = await appeler(supprimer, { cookie: o.cookie, methode: "DELETE", params: { id } });
    expect(s.status).toBe(200);
    expect(s.corps.prochainRendezVous).toBeNull();
    expect(await db().rendezVous.count({ where: { id } })).toBe(0);
    expect(
      await db().journalAcces.count({
        where: { patientId: patient.id, userId: o.id, action: "MODIFICATION" },
      }),
    ).toBe(3);
  });

  it("ÉCHEC : jour passé, à plus d'un an, avant 7 h ou après 21 h (400)", async () => {
    const o = await ortho();
    const { patient } = await famille();
    for (const c of [
      creneau(dans(-1)),
      creneau(dans(400)),
      creneau(dans(3), "06:30"),
      creneau(dans(3), "20:45", 30),
    ]) {
      const r = await prendre(o.cookie, patient.id, c);
      expect(r.status).toBe(400);
      expect(r.corps.erreur.code).toBe("rendez_vous_invalide");
    }
    expect((await prendre(o.cookie, patient.id, creneau("31/12/2026"))).status).toBe(400);
    expect(await db().rendezVous.count({ where: { patientId: patient.id } })).toBe(0);
  });

  it("ÉCHEC : créneau déjà pris (409) ; bord à bord, ça passe ; un collègue peut le même créneau", async () => {
    const o = await ortho();
    const a = await famille();
    const b = await famille();
    expect((await prendre(o.cookie, a.patient.id, creneau(dans(4), "14:00", 45))).status).toBe(201);
    const pris = await prendre(o.cookie, b.patient.id, creneau(dans(4), "14:30", 30));
    expect(pris.status).toBe(409);
    expect(pris.corps.erreur.code).toBe("creneau_pris");
    expect((await prendre(o.cookie, b.patient.id, creneau(dans(4), "14:45"))).status).toBe(201);
    const collegue = await ortho();
    expect((await prendre(collegue.cookie, b.patient.id, creneau(dans(4), "14:00"))).status).toBe(
      201,
    );
    // Déplacer sur lui-même ne compte pas comme un chevauchement.
    const id = (await lireAgenda({ cookie: o.cookie }, dans(4))).corps.rendezVous[0].id;
    const d = await appeler(deplacer, {
      cookie: o.cookie,
      methode: "PATCH",
      params: { id },
      corps: creneau(dans(4), "14:00", 30),
    });
    expect(d.status).toBe(200);
  });
});

describe("agenda : droits", () => {
  it("ÉCHEC : un orthophoniste d'un autre cabinet ne prend pas de rendez-vous pour le patient (404)", async () => {
    const { patient } = await famille();
    expect((await prendre(cookieOrthoB, patient.id, creneau(dans(3)))).status).toBe(404);
  });

  it("ÉCHEC : le rendez-vous d'un autre agenda ne se lit, ne se déplace ni ne se supprime (404)", async () => {
    const o = await ortho();
    const collegue = await ortho();
    const { patient } = await famille();
    const id = (await prendre(o.cookie, patient.id, creneau(dans(3)))).corps.rendezVous.id;
    for (const cookie of [collegue.cookie, cookieOrthoB]) {
      expect(
        (
          await appeler(deplacer, {
            cookie,
            methode: "PATCH",
            params: { id },
            corps: creneau(dans(5)),
          })
        ).status,
      ).toBe(404);
      expect((await appeler(supprimer, { cookie, methode: "DELETE", params: { id } })).status).toBe(
        404,
      );
      expect((await lireAgenda({ cookie }, dans(3))).corps.rendezVous).toEqual([]);
    }
    expect(await db().rendezVous.count({ where: { id } })).toBe(1);
  });

  it("ÉCHEC : la famille n'a pas d'agenda et ne prend pas de rendez-vous (404)", async () => {
    const { patient, bearer } = await famille();
    expect((await lireAgenda({ bearer })).status).toBe(404);
    const r = await appeler(creer, {
      bearer,
      corps: { patientId: patient.id, ...creneau(dans(3)) },
    });
    expect(r.status).toBe(404);
  });

  it("ÉCHEC : sans connexion (401)", async () => {
    expect((await lireAgenda({})).status).toBe(401);
  });
});

describe("prochain rendez-vous = fin du programme", () => {
  it("brouillon : le prochain rendez-vous ; envoi : « jusqu'au » ; famille : la date", async () => {
    const o = await ortho();
    const { patient, bearer } = await famille();
    await appeler(ajouter, {
      cookie: o.cookie,
      params: { id: patient.id },
      corps: { exerciceId: exercice, niveau: 1 },
    });
    await prendre(o.cookie, patient.id, creneau(dans(21), "11:00", 45));
    await prendre(o.cookie, patient.id, creneau(dans(14), "11:00", 45));
    const b = await appeler(brouillon, { cookie: o.cookie, params: { id: patient.id } });
    expect(b.corps.prochainRendezVous).toMatchObject({ date: dans(14), heure: "11:00" });
    expect(b.corps.creneauHabituel).toEqual({ heure: "11:00", dureeMinutes: 45 });

    const envoi = await appeler(envoyer, { cookie: o.cookie, params: { id: patient.id } });
    expect(envoi.corps.version.jusquAu).toBe(dans(14));
    expect(
      (await appeler(semaine, { bearer, params: { id: patient.id } })).corps.programme.jusquAu,
    ).toBe(dans(14));

    // Un rendez-vous plus tard (pas le prochain) : rien à renvoyer.
    await prendre(o.cookie, patient.id, creneau(dans(28)));
    expect(
      (await appeler(brouillon, { cookie: o.cookie, params: { id: patient.id } })).corps
        .modifieDepuisEnvoi,
    ).toBe(false);
    // Le prochain est déplacé : le programme est à renvoyer ; la famille garde l'ancienne date.
    await appeler(deplacer, {
      cookie: o.cookie,
      methode: "PATCH",
      params: { id: b.corps.prochainRendezVous.id },
      corps: creneau(dans(7), "11:00", 45),
    });
    expect(
      (await appeler(brouillon, { cookie: o.cookie, params: { id: patient.id } })).corps
        .modifieDepuisEnvoi,
    ).toBe(true);
    expect(
      (await appeler(semaine, { bearer, params: { id: patient.id } })).corps.programme.jusquAu,
    ).toBe(dans(14));
  });

  it("sans rendez-vous : version sans fin (null)", async () => {
    const o = await ortho();
    const { patient, bearer } = await famille();
    await appeler(ajouter, {
      cookie: o.cookie,
      params: { id: patient.id },
      corps: { exerciceId: exercice, niveau: 1 },
    });
    await appeler(envoyer, { cookie: o.cookie, params: { id: patient.id } });
    expect(
      (await appeler(semaine, { bearer, params: { id: patient.id } })).corps.programme.jusquAu,
    ).toBeNull();
  });
});

describe("fin de séance : prendre le prochain rendez-vous", () => {
  async function seanceOuverte(cookie: string, patientId: string) {
    return (await appeler(preparation, { cookie, params: { id: patientId } })).corps.seance
      .id as string;
  }

  it("« Terminer la séance » ajoute le rendez-vous à l'agenda", async () => {
    const o = await ortho();
    const { patient } = await famille();
    const seanceId = await seanceOuverte(o.cookie, patient.id);
    const r = await appeler(terminer, {
      cookie: o.cookie,
      params: { id: patient.id, seanceId },
      corps: { rendezVous: creneau(dans(14), "16:00", 45) },
    });
    expect(r.status).toBe(204);
    const p = await appeler(preparation, { cookie: o.cookie, params: { id: patient.id } });
    expect(p.corps.prochainRendezVous).toMatchObject({ date: dans(14), heure: "16:00" });
    expect((await lireAgenda({ cookie: o.cookie }, dans(14))).corps.rendezVous).toHaveLength(1);
  });

  it("sans corps : la séance se termine, aucun rendez-vous", async () => {
    const o = await ortho();
    const { patient } = await famille();
    const seanceId = await seanceOuverte(o.cookie, patient.id);
    const r = await appeler(terminer, {
      cookie: o.cookie,
      methode: "POST",
      params: { id: patient.id, seanceId },
    });
    expect(r.status).toBe(204);
    expect(await db().rendezVous.count({ where: { patientId: patient.id } })).toBe(0);
  });

  it("ÉCHEC : créneau pris → la séance n'est PAS terminée, aucun rendez-vous créé", async () => {
    const o = await ortho();
    const a = await famille();
    const b = await famille();
    await prendre(o.cookie, a.patient.id, creneau(dans(9), "10:00", 45));
    const seanceId = await seanceOuverte(o.cookie, b.patient.id);
    const r = await appeler(terminer, {
      cookie: o.cookie,
      params: { id: b.patient.id, seanceId },
      corps: { rendezVous: creneau(dans(9), "10:30") },
    });
    expect(r.status).toBe(409);
    expect(
      (await db().seance.findUniqueOrThrow({ where: { id: seanceId } })).termineeLe,
    ).toBeNull();
    expect(await db().rendezVous.count({ where: { patientId: b.patient.id } })).toBe(0);
  });
});
