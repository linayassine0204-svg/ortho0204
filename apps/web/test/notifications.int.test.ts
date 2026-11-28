import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { jourLocal, type TexteEmail, type TextePush } from "@app/shared";
import { GET as lirePrefs, PUT as prefs } from "@/app/api/notifications/preferences/route";
import { DELETE as retirer, POST as enregistrer } from "@/app/api/notifications/appareils/route";
import { POST as ecrire } from "@/app/api/patients/[id]/messagerie/messages/route";
import { POST as envoyerConseil } from "@/app/api/patients/[id]/conseils/route";
import { POST as inviter } from "@/app/api/patients/[id]/invitations/route";
import { PUT as reglages } from "@/app/api/cabinet/reglages/route";
import { db } from "@/lib/serveur/db";
import { lireBoiteLocale, pushExpo, type Canaux } from "@/lib/serveur/notifications/canaux";
import { traiterNotifications } from "@/lib/serveur/notifications/taches";
import {
  appeler,
  creerCabinet,
  creerCompte,
  creerPatient,
  jetonMobile,
  jetonWeb,
  unique,
} from "./outils";

// Notifications : planification des rappels, textes neutres (aucun prénom ni pathologie),
// préférences respectées, aucune alerte de messagerie si elle est désactivée, alerte
// d'inactivité pour l'orthophoniste, e-mail d'invitation capturé en local. Données FICTIVES.

const JOUR_MS = 24 * 60 * 60 * 1000;

/** Canaux factices : retiennent ce qui serait envoyé, pour chaque destinataire. */
function canauxFactices() {
  const push: { jetons: string[]; texte: TextePush; type: string }[] = [];
  const emails: { a: string; texte: TexteEmail }[] = [];
  const canaux: Canaux = {
    push: {
      async envoyer(jetons, texte, type) {
        push.push({ jetons, texte, type });
        return { envoye: true, jetonsInvalides: [] };
      },
    },
    email: {
      async envoyer(a, texte) {
        emails.push({ a, texte });
        return { envoye: true };
      },
    },
  };
  return { canaux, push, emails };
}

/** Cabinet, orthophoniste, enfant (pathologie), parent consentant avec un téléphone, programme envoyé. */
async function famille(options: { messagerie?: boolean; programmeIlYa?: number } = {}) {
  const cab = await creerCabinet(options.messagerie ?? true);
  const ortho = await creerCompte("ORTHO", cab.id);
  const parent = await creerCompte("PARENT", cab.id);
  const enfant = await creerPatient(cab.id, { tuteurIds: [parent.id] });
  const categorie = await db().categorie.create({
    data: { nom: `Pathologie fictive ${unique()}`, slug: `patho-${unique()}` },
  });
  await db().patientPathologie.create({
    data: { patientId: enfant.id, categorieId: categorie.id },
  });
  const exercice = await db().exercice.create({
    data: {
      categorieId: categorie.id,
      titre: `Exercice ${unique()}`,
      description: "Fictif.",
      ageMin: 3,
      ageMax: 12,
      dureeMinutes: 5,
      materiel: [],
      apercuConsigne: "Fictif.",
      niveaux: { create: [1, 2, 3].map((niveau) => ({ niveau, consigne: "Fictif." })) },
    },
  });
  const envoiLe = new Date(Date.now() - (options.programmeIlYa ?? 2) * JOUR_MS);
  await db().programme.create({
    data: {
      patientId: enfant.id,
      titre: "Programme fictif",
      dateDebut: envoiLe,
      elements: { create: [{ exerciceId: exercice.id, niveau: 1, foisParSemaine: 3, jours: [] }] },
      versions: { create: [{ numero: 1, envoyeLe: envoiLe, contenu: [] }] },
    },
  });
  const jeton = `ExponentPushToken[fictif${unique()}${unique()}]`;
  await db().appareilPush.create({ data: { userId: parent.id, jeton } });
  return {
    cab,
    ortho,
    parent,
    enfant,
    categorie,
    jeton,
    cookie: await jetonWeb(ortho.id),
    bearer: await jetonMobile(parent.id),
  };
}

/** Midi (environ) à Paris, aujourd'hui : rappel réglé à 11 h → dû. */
const midiParis = () => new Date(`${jourLocal(new Date()).date}T10:30:00Z`);

/** Envois en file pour ce compte. */
const fileDe = (userId: string) => db().envoiNotification.findMany({ where: { userId } });

afterAll(() => db().$disconnect());

describe("rappels d'exercices", () => {
  it("au jour et à l'heure choisis : un push et un e-mail neutres, une seule fois", async () => {
    const f = await famille();
    const { jour } = jourLocal(midiParis());
    await appeler(prefs, {
      bearer: f.bearer,
      methode: "PUT",
      corps: { rappelJours: [jour], rappelHeure: "11:00" },
    });
    const { canaux, push, emails } = canauxFactices();

    await traiterNotifications(db(), canaux, midiParis());
    const pour = push.filter((p) => p.jetons.includes(f.jeton));
    expect(pour).toEqual([
      {
        jetons: [f.jeton],
        texte: { titre: "Rappel", corps: "C'est l'heure des exercices." },
        type: "RAPPEL",
      },
    ]);
    expect(emails.filter((e) => e.a === f.parent.email).map((e) => e.texte.sujet)).toEqual([
      "Rappel",
    ]);

    // Deuxième passe : rien de plus (pas de doublon).
    const avant = push.length;
    await traiterNotifications(db(), canaux, new Date(midiParis().getTime() + 5 * 60_000));
    expect(push.filter((p) => p.jetons.includes(f.jeton))).toHaveLength(1);
    expect(push.length).toBe(avant);
  });

  it("avant l'heure, un autre jour, ou sans jour choisi : pas de rappel", async () => {
    const f = await famille();
    const { canaux, push } = canauxFactices();
    // Sans réglage : aucun rappel.
    await traiterNotifications(db(), canaux, midiParis());
    await appeler(prefs, {
      bearer: f.bearer,
      methode: "PUT",
      corps: { rappelJours: [jourLocal(midiParis()).jour], rappelHeure: "15:00" },
    });
    await traiterNotifications(db(), canaux, midiParis());
    expect(push.filter((p) => p.jetons.includes(f.jeton))).toEqual([]);
    expect(await fileDe(f.parent.id)).toEqual([]);
  });

  it("couper les rappels les arrête, y compris un rappel déjà en file", async () => {
    const f = await famille();
    const { jour } = jourLocal(midiParis());
    await appeler(prefs, {
      bearer: f.bearer,
      methode: "PUT",
      corps: { rappelJours: [jour], rappelHeure: "11:00" },
    });
    // Rappel planifié, puis la famille coupe tout avant l'envoi.
    await db().envoiNotification.create({
      data: { userId: f.parent.id, canal: "PUSH", type: "RAPPEL", cle: `test:${unique()}` },
    });
    const r = await appeler(prefs, {
      bearer: f.bearer,
      methode: "PUT",
      corps: { toutCouper: true },
    });
    expect(r.corps.preferences.toutCouper).toBe(true);
    const { canaux, push, emails } = canauxFactices();
    await traiterNotifications(db(), canaux, midiParis());
    expect(push.filter((p) => p.jetons.includes(f.jeton))).toEqual([]);
    expect(emails.filter((e) => e.a === f.parent.email)).toEqual([]);
    expect((await fileDe(f.parent.id)).every((e) => e.statut === "IGNORE")).toBe(true);
  });

  it("rappel sans programme envoyé : rien à rappeler", async () => {
    const cab = await creerCabinet();
    const parent = await creerCompte("PARENT", cab.id);
    await creerPatient(cab.id, { tuteurIds: [parent.id] });
    const bearer = await jetonMobile(parent.id);
    await db().appareilPush.create({
      data: { userId: parent.id, jeton: `ExponentPushToken[x${unique()}${unique()}]` },
    });
    await appeler(prefs, {
      bearer,
      methode: "PUT",
      corps: { rappelJours: [jourLocal(midiParis()).jour], rappelHeure: "11:00" },
    });
    const { canaux, emails } = canauxFactices();
    await traiterNotifications(db(), canaux, midiParis());
    expect(emails.filter((e) => e.a === parent.email)).toEqual([]);
  });
});

describe("nouveau message", () => {
  it("push neutre : jamais le contenu du message, ni prénom, ni pathologie", async () => {
    const f = await famille();
    await appeler(ecrire, {
      cookie: f.cookie,
      params: { id: f.enfant.id },
      corps: { contenu: `${f.enfant.prenom} a bien progressé en ${f.categorie.nom} (fictif).` },
    });
    const { canaux, push, emails } = canauxFactices();
    await traiterNotifications(db(), canaux);
    const pour = push.filter((p) => p.jetons.includes(f.jeton));
    expect(pour).toEqual([
      {
        jetons: [f.jeton],
        texte: { titre: "Nouveau message", corps: "Vous avez un nouveau message." },
        type: "MESSAGE",
      },
    ]);
    // Le contenu ne part jamais par e-mail.
    expect(emails.filter((e) => e.a === f.parent.email)).toEqual([]);
    const tout = JSON.stringify([...push, ...emails]);
    expect(tout).not.toContain(f.enfant.prenom);
    expect(tout).not.toContain(f.categorie.nom);
    expect(tout).not.toContain("progressé");
  });

  it("messagerie désactivée : aucune alerte de message", async () => {
    const f = await famille();
    await appeler(ecrire, {
      cookie: f.cookie,
      params: { id: f.enfant.id },
      corps: { contenu: "Fictif." },
    });
    await appeler(reglages, {
      cookie: f.cookie,
      methode: "PUT",
      corps: { messagerieActivee: false },
    });
    const { canaux, push } = canauxFactices();
    await traiterNotifications(db(), canaux);
    expect(push.filter((p) => p.jetons.includes(f.jeton))).toEqual([]);
    expect((await fileDe(f.parent.id)).map((e) => e.statut)).toEqual(["IGNORE"]);
  });

  it("préférence « nouveau message » coupée : pas de push", async () => {
    const f = await famille();
    await appeler(prefs, { bearer: f.bearer, methode: "PUT", corps: { pushMessages: false } });
    await appeler(ecrire, {
      cookie: f.cookie,
      params: { id: f.enfant.id },
      corps: { contenu: "Fictif." },
    });
    const { canaux, push } = canauxFactices();
    await traiterNotifications(db(), canaux);
    expect(push.filter((p) => p.jetons.includes(f.jeton))).toEqual([]);
  });
});

describe("nouveau conseil", () => {
  it("push et e-mail neutres (lien vers le site seulement) ; sans consentement : rien", async () => {
    const f = await famille();
    const r = await appeler(envoyerConseil, {
      cookie: f.cookie,
      params: { id: f.enfant.id },
      corps: {
        contenu: {
          titre: `Pour ${f.enfant.prenom}`,
          aFaire: ["Lire ensemble (fictif)."],
          aEviter: [],
        },
        planification: { repetition: "UNE_FOIS" },
      },
    });
    expect(r.status).toBe(201);
    const { canaux, push, emails } = canauxFactices();
    await traiterNotifications(db(), canaux);
    expect(push.filter((p) => p.jetons.includes(f.jeton)).map((p) => p.texte.corps)).toEqual([
      "Vous avez un nouveau conseil.",
    ]);
    const email = emails.find((e) => e.a === f.parent.email);
    expect(email?.texte.sujet).toBe("Un nouveau conseil vous attend");
    expect(email?.texte.texte).toContain("http://localhost:3000/famille");
    expect(JSON.stringify(email)).not.toContain(f.enfant.prenom);
    expect(JSON.stringify(email)).not.toContain("Lire ensemble");

    // Consentement retiré : plus rien n'est envoyé pour les conseils suivants.
    await db().consentement.updateMany({
      where: { userId: f.parent.id, type: "DONNEES_SANTE" },
      data: { retire: true, retireLe: new Date() },
    });
    await appeler(envoyerConseil, {
      cookie: f.cookie,
      params: { id: f.enfant.id },
      corps: {
        contenu: { titre: "Autre (fictif)", aFaire: ["Fictif."], aEviter: [] },
        planification: { repetition: "UNE_FOIS" },
      },
    });
    const deuxieme = canauxFactices();
    await traiterNotifications(db(), deuxieme.canaux);
    expect(deuxieme.push.filter((p) => p.jetons.includes(f.jeton))).toEqual([]);
  });
});

describe("alerte d'inactivité pour l'orthophoniste", () => {
  it("rien depuis plus de 10 jours : un e-mail neutre, une seule fois ; sans prénom", async () => {
    const f = await famille({ programmeIlYa: 15 });
    const { canaux, emails } = canauxFactices();
    await traiterNotifications(db(), canaux);
    const pour = emails.filter((e) => e.a === f.ortho.email);
    expect(pour).toHaveLength(1);
    expect(pour[0]?.texte.sujet).toBe("Des patients sont à recontacter");
    expect(pour[0]?.texte.texte).toContain("http://localhost:3000/patients");
    expect(JSON.stringify(pour)).not.toContain(f.enfant.prenom);
    await traiterNotifications(db(), canaux);
    expect(emails.filter((e) => e.a === f.ortho.email)).toHaveLength(1);
  });

  it("l'orthophoniste peut couper ces alertes", async () => {
    const f = await famille({ programmeIlYa: 15 });
    await appeler(prefs, { cookie: f.cookie, methode: "PUT", corps: { alertesInactivite: false } });
    const { canaux, emails } = canauxFactices();
    await traiterNotifications(db(), canaux);
    expect(emails.filter((e) => e.a === f.ortho.email)).toEqual([]);
  });

  it("patient actif (programme envoyé il y a 2 jours) : pas d'alerte", async () => {
    const f = await famille({ programmeIlYa: 2 });
    const { canaux, emails } = canauxFactices();
    await traiterNotifications(db(), canaux);
    expect(emails.filter((e) => e.a === f.ortho.email)).toEqual([]);
  });
});

describe("e-mail d'invitation, capturé en local (aucun envoi réel)", () => {
  const dossier = join(tmpdir(), `boite-test-${unique()}`);
  beforeEach(() => {
    process.env.BOITE_LOCALE_DOSSIER = dossier;
  });
  afterAll(() => rm(dossier, { recursive: true, force: true }));

  it("texte neutre : un lien, ni le prénom de l'enfant ni sa pathologie", async () => {
    const f = await famille();
    const r = await appeler(inviter, {
      cookie: f.cookie,
      params: { id: f.enfant.id },
      corps: { email: `invite.${unique()}@exemple.test`, role: "PARENT" },
    });
    expect(r.status).toBe(201);
    expect(r.corps.emailEnvoye).toBe(true);
    const [capture] = await lireBoiteLocale();
    expect(capture).toMatchObject({ canal: "EMAIL", titre: "Votre invitation" });
    expect(capture?.texte).toContain(r.corps.lien);
    expect(capture?.texte).not.toContain(f.enfant.prenom);
    expect(capture?.texte).not.toContain(f.categorie.nom);
  });
});

describe("préférences et téléphones (API)", () => {
  it("chacun lit et règle ses propres préférences ; valeurs invalides refusées", async () => {
    const f = await famille();
    const lu = await appeler(lirePrefs, { bearer: f.bearer });
    expect(lu.corps.preferences).toMatchObject({
      toutCouper: false,
      rappelJours: [],
      rappelHeure: null,
    });
    expect(
      (await appeler(prefs, { bearer: f.bearer, methode: "PUT", corps: { rappelHeure: "25:00" } }))
        .status,
    ).toBe(400);
    expect((await appeler(lirePrefs, {})).status).toBe(401);
  });

  it("enregistrer et retirer son téléphone ; impossible de retirer celui d'un autre", async () => {
    const f = await famille();
    const jeton = `ExponentPushToken[nouveau${unique()}${unique()}]`;
    expect((await appeler(enregistrer, { bearer: f.bearer, corps: { jeton } })).status).toBe(204);
    expect(await db().appareilPush.count({ where: { jeton, userId: f.parent.id } })).toBe(1);
    expect(
      (await appeler(enregistrer, { bearer: f.bearer, corps: { jeton: "pas-un-jeton" } })).status,
    ).toBe(400);

    const autre = await famille();
    await appeler(retirer, { bearer: autre.bearer, methode: "DELETE", corps: { jeton } });
    expect(await db().appareilPush.count({ where: { jeton } })).toBe(1);
    await appeler(retirer, { bearer: f.bearer, methode: "DELETE", corps: { jeton } });
    expect(await db().appareilPush.count({ where: { jeton } })).toBe(0);
  });
});

describe("service de push Expo", () => {
  it("ne reçoit que le jeton, le texte neutre et le type ; oublie les téléphones désinstallés", async () => {
    let corps: unknown;
    const faux = (async (_url: string, init: RequestInit) => {
      corps = JSON.parse(String(init.body));
      return new Response(
        JSON.stringify({
          data: [{ status: "ok" }, { status: "error", details: { error: "DeviceNotRegistered" } }],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const r = await pushExpo(undefined, faux).envoyer(
      ["ExponentPushToken[a]", "ExponentPushToken[b]"],
      { titre: "Nouveau message", corps: "Vous avez un nouveau message." },
      "MESSAGE",
    );
    expect(corps).toEqual([
      {
        to: "ExponentPushToken[a]",
        title: "Nouveau message",
        body: "Vous avez un nouveau message.",
        sound: "default",
        data: { type: "MESSAGE" },
      },
      {
        to: "ExponentPushToken[b]",
        title: "Nouveau message",
        body: "Vous avez un nouveau message.",
        sound: "default",
        data: { type: "MESSAGE" },
      },
    ]);
    expect(r).toEqual({ envoye: true, jetonsInvalides: ["ExponentPushToken[b]"] });
  });
});
