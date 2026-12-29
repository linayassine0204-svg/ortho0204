import type { Prisma, PrismaClient } from "@app/db";
import {
  jourLocal,
  materielSeance,
  proposerSeance,
  resumeMaison,
  type Creneau,
  type ElementPourResume,
  type Jour,
  type ModificationElementSeance,
  type ModificationSeance,
  type Niveau,
  type OrigineElement,
  type RaisonProposition,
  type ResultatRealisation,
} from "@app/shared";
import { can, type Acteur } from "./droits";
import { erreurs } from "./erreurs";
import { listerExercices } from "./exercices";
import { historiquePatient } from "./historique";
import { journaliserAcces } from "./journal";
import { infosRendezVous, prendreRendezVous } from "./rendez-vous";
import { ageEnAnnees, patientAutorise } from "./patients";
import { ficheSeancePdf } from "./pdf-seance";

// Préparation d'une séance au cabinet (orthophoniste du cabinet seulement).
// - Une seule séance « en préparation » par patient (garanti par la base). Elle est
//   créée à la première ouverture de « Préparation », avec la séance PROPOSÉE.
// - Les propositions viennent de règles simples (packages/shared/src/seance.ts), sans IA.
// - L'orthophoniste accepte, change ou retire chaque proposition, et ajoute des exercices
//   depuis le panneau Bibliothèque.

const JOUR_MS = 24 * 60 * 60 * 1000;
/** Sans séance terminée, le résumé et les résultats portent sur les 14 derniers jours. */
const JOURS_SANS_SEANCE = 14;
/** Nombre de séances passées listées dans la Fiche. */
const SEANCES_PASSEES = 100;

const inclusionElement = {
  exercice: { include: { categorie: true, niveaux: true } },
} satisfies Prisma.ElementSeanceInclude;

type ElementCharge = Prisma.ElementSeanceGetPayload<{ include: typeof inclusionElement }>;
type Client = PrismaClient | Prisma.TransactionClient;

/** Exercice d'une séance, tel que l'écran et la fiche PDF l'affichent. */
export interface ElementSeanceVue {
  id: string;
  exerciceId: string;
  titre: string;
  apercuConsigne: string;
  categorie: { nom: string; slug: string };
  niveau: Niveau;
  /** Consigne du niveau choisi. */
  consigne: string;
  dureeMinutes: number;
  materiel: string[];
  aValider: boolean;
  origine: OrigineElement;
  raison: RaisonProposition | null;
  /** Faux : proposition en attente (pas encore dans la séance). */
  retenu: boolean;
}

function versVue(e: ElementCharge): ElementSeanceVue {
  return {
    id: e.id,
    exerciceId: e.exerciceId,
    titre: e.exercice.titre,
    apercuConsigne: e.exercice.apercuConsigne,
    categorie: { nom: e.exercice.categorie.nom, slug: e.exercice.categorie.slug },
    niveau: e.niveau as Niveau,
    consigne: e.exercice.niveaux.find((n) => n.niveau === e.niveau)?.consigne ?? "",
    dureeMinutes: e.exercice.dureeMinutes,
    materiel: [...e.exercice.materiel],
    aValider: e.exercice.aValider,
    origine: e.origine,
    raison: e.raison,
    retenu: e.retenu,
  };
}

/** L'orthophoniste du cabinet prépare : droit « modifier » sur la section préparation. */
function autoriser(prisma: PrismaClient, acteur: Acteur, patientId: string) {
  return patientAutorise(prisma, acteur, patientId, "modifier", "preparation");
}

/** Dernière séance terminée du patient (avant `avant` si fourni). */
function derniereSeanceTerminee(prisma: Client, patientId: string, avant?: Date) {
  return prisma.seance.findFirst({
    where: {
      patientId,
      termineeLe: { not: null },
      ...(avant ? { date: { lt: avant } } : {}),
    },
    orderBy: { date: "desc" },
    include: {
      elements: {
        where: { retenu: true },
        orderBy: { ordre: "asc" },
        include: { exercice: { select: { titre: true } } },
      },
    },
  });
}

function programmeActif(prisma: Client, patientId: string) {
  return prisma.programme.findFirst({
    where: { patientId, actif: true },
    include: {
      elements: {
        where: { retireLe: null },
        orderBy: { ordre: "asc" },
        include: { exercice: { select: { titre: true } } },
      },
    },
  });
}

/** Début de la période « depuis la dernière séance » (instant). */
function debutPeriode(derniere: { date: Date } | null, maintenant: Date): Date {
  return derniere?.date ?? new Date(maintenant.getTime() - JOURS_SANS_SEANCE * JOUR_MS);
}

/**
 * Calcule la séance proposée (règles simples) pour un patient.
 * `exclus` : exercices déjà dans la séance.
 */
async function calculerPropositions(
  prisma: Client,
  acteur: Acteur,
  patientId: string,
  exclus: string[],
  maintenant: Date,
) {
  const [patient, derniere, programme] = await Promise.all([
    prisma.patient.findUniqueOrThrow({
      where: { id: patientId },
      select: {
        dateNaissance: true,
        pathologies: { select: { categorie: { select: { slug: true, nom: true } } } },
      },
    }),
    derniereSeanceTerminee(prisma, patientId),
    programmeActif(prisma, patientId),
  ]);
  const exercices = await listerExercices(prisma, acteur);
  const realisations = programme
    ? await prisma.realisation.findMany({
        where: {
          element: { programme: { patientId } },
          date: { gte: debutPeriode(derniere, maintenant) },
        },
        select: {
          date: true,
          fait: true,
          ressenti: true,
          score: true,
          scoreMax: true,
          element: { select: { exerciceId: true } },
        },
      })
    : [];
  const resultats: ResultatRealisation[] = realisations.map((r) => ({
    exerciceId: r.element.exerciceId,
    date: r.date,
    fait: r.fait,
    ressenti: r.ressenti,
    score: r.score,
    scoreMax: r.scoreMax,
  }));
  return proposerSeance({
    patient: {
      age: ageEnAnnees(patient.dateNaissance, maintenant),
      pathologies: patient.pathologies
        .map((p) => p.categorie)
        .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
        .map((c) => c.slug),
    },
    exercices,
    // Le plus récent d'abord : la dernière séance, puis le programme à la maison.
    travailles: [
      ...(derniere?.elements ?? []).map((e) => ({ exerciceId: e.exerciceId, niveau: e.niveau })),
      ...(programme?.elements ?? []).map((e) => ({ exerciceId: e.exerciceId, niveau: e.niveau })),
    ],
    resultats,
    exclus,
  });
}

/** Ajoute les propositions à la séance, à la suite des exercices déjà présents. */
async function insererPropositions(
  prisma: Client,
  acteur: Acteur,
  patientId: string,
  seanceId: string,
  maintenant: Date,
  /** Exercices à ne pas reproposer en plus de ceux de la séance (« autres suggestions »). */
  autresExclus: string[] = [],
) {
  const presents = await prisma.elementSeance.findMany({
    where: { seanceId },
    select: { exerciceId: true, ordre: true },
  });
  const propositions = await calculerPropositions(
    prisma,
    acteur,
    patientId,
    [...presents.map((p) => p.exerciceId), ...autresExclus],
    maintenant,
  );
  const depart = Math.max(0, ...presents.map((p) => p.ordre));
  await prisma.elementSeance.createMany({
    data: propositions.map((p, i) => ({
      seanceId,
      exerciceId: p.exerciceId,
      niveau: p.niveau,
      ordre: depart + i + 1,
      origine: "PROPOSITION" as const,
      raison: p.raison,
      retenu: false,
    })),
    skipDuplicates: true,
  });
}

function estDoublon(erreur: unknown): boolean {
  return (
    typeof erreur === "object" &&
    erreur !== null &&
    "code" in erreur &&
    (erreur as { code: unknown }).code === "P2002"
  );
}

/**
 * Séance en préparation du patient ; créée si elle n'existe pas, avec la séance proposée
 * (sauf `avecPropositions: false`, quand on réutilise une séance passée).
 */
async function seanceEnPreparation(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  maintenant: Date,
  avecPropositions = true,
) {
  const existante = await prisma.seance.findFirst({ where: { patientId, termineeLe: null } });
  if (existante) return existante;
  try {
    return await prisma.$transaction(async (tx) => {
      const seance = await tx.seance.create({
        data: { patientId, orthoId: acteur.id, date: maintenant },
      });
      if (avecPropositions) await insererPropositions(tx, acteur, patientId, seance.id, maintenant);
      return seance;
    });
  } catch (erreur) {
    // Deux ouvertures simultanées : la base n'en garde qu'une, on relit celle-là.
    if (!estDoublon(erreur)) throw erreur;
    return prisma.seance.findFirstOrThrow({ where: { patientId, termineeLe: null } });
  }
}

/** Séance de ce patient (sinon 404). `modifiable` : refusée si elle est terminée. */
async function seanceDuPatient(
  prisma: Client,
  patientId: string,
  seanceId: string,
  modifiable = true,
) {
  const seance = await prisma.seance.findFirst({ where: { id: seanceId, patientId } });
  if (!seance) throw erreurs.introuvable();
  if (modifiable && seance.termineeLe !== null) throw erreurs.seanceTerminee();
  return seance;
}

async function elementsDe(prisma: Client, seanceId: string) {
  const elements = await prisma.elementSeance.findMany({
    where: { seanceId },
    orderBy: [{ ordre: "asc" }, { createdAt: "asc" }],
    include: inclusionElement,
  });
  return elements.map(versVue);
}

/** Exercice visible par l'orthophoniste (commun ou de son cabinet), sinon 404. */
async function exerciceVisible(prisma: Client, acteur: Acteur, exerciceId: string) {
  const exercice = await prisma.exercice.findUnique({ where: { id: exerciceId } });
  if (!exercice || !can(acteur, "lire", { type: "exercice", cabinetId: exercice.cabinetId })) {
    throw erreurs.introuvable();
  }
  return exercice;
}

async function prochainOrdre(prisma: Client, seanceId: string) {
  const max = await prisma.elementSeance.aggregate({
    where: { seanceId },
    _max: { ordre: true },
  });
  return (max._max.ordre ?? 0) + 1;
}

// ─── Lecture ────────────────────────────────────────────────────────────────

/**
 * Tout ce qu'affiche « Préparation » : la séance en construction (proposée + retenue),
 * et le résumé avant séance. La lecture est journalisée. (Les séances passées sont dans
 * la Fiche : `listerSeancesPassees`.)
 */
export async function lirePreparation(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  maintenant = new Date(),
) {
  await autoriser(prisma, acteur, patientId);
  await journaliserAcces(prisma, { userId: acteur.id, patientId, section: "preparation" });
  const seance = await seanceEnPreparation(prisma, acteur, patientId, maintenant);
  const [elements, derniere, programme, historique] = await Promise.all([
    elementsDe(prisma, seance.id),
    derniereSeanceTerminee(prisma, patientId),
    programmeActif(prisma, patientId),
    historiquePatient(prisma, patientId),
  ]);

  // Résumé de la maison : du jour de la dernière séance à hier (heure de Paris).
  const aujourdhui = jourLocal(maintenant).date;
  const depuis = jourLocal(debutPeriode(derniere, maintenant)).date;
  let maison = null;
  if (programme && programme.elements.length > 0) {
    const realisations = await prisma.realisation.findMany({
      where: {
        elementProgrammeId: { in: programme.elements.map((e) => e.id) },
        date: { gte: new Date(new Date(`${depuis}T00:00:00Z`).getTime() - JOUR_MS) },
      },
      select: {
        elementProgrammeId: true,
        date: true,
        fait: true,
        ressenti: true,
        score: true,
        scoreMax: true,
      },
    });
    maison = resumeMaison({
      depuis,
      aujourdhui,
      elements: programme.elements.map((e): ElementPourResume => ({
        elementId: e.id,
        titre: e.exercice.titre,
        niveau: e.niveau,
        foisParSemaine: e.foisParSemaine,
        jours: e.jours as Jour[],
      })),
      realisations: realisations.map((r) => ({
        elementId: r.elementProgrammeId,
        jour: jourLocal(r.date).date,
        fait: r.fait,
        ressenti: r.ressenti,
        score: r.score,
        scoreMax: r.scoreMax,
      })),
    });
  }

  return {
    /** Prochain rendez-vous (déjà pris ?) et créneau habituel : pour la fin de séance. */
    ...(await infosRendezVous(prisma, patientId, maintenant)),
    /** Par exercice : déjà fait combien de fois (séance, maison), niveau, scores, ressentis. */
    historique,
    seance: {
      id: seance.id,
      date: seance.date,
      objectifs: seance.objectifs,
      materiel: seance.materiel,
      notes: seance.notes,
      pointsAReprendre: seance.pointsAReprendre,
      elements,
    },
    resume: {
      maison,
      derniereSeance: derniere
        ? {
            date: derniere.date,
            notes: derniere.notes,
            pointsAReprendre: derniere.pointsAReprendre,
            /** Exercices faits à cette séance (au cabinet). */
            exercices: derniere.elements.map((e) => ({
              titre: e.exercice.titre,
              niveau: e.niveau,
            })),
          }
        : null,
    },
  };
}
export type Preparation = Awaited<ReturnType<typeof lirePreparation>>;

// ─── Construction de la séance ─────────────────────────────────────────────

/**
 * Ajout depuis le panneau Bibliothèque, au niveau choisi. Si l'exercice était proposé
 * (en attente), la proposition est acceptée à ce niveau. Déjà retenu : 409.
 */
export async function ajouterElementSeance(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  seanceId: string,
  d: { exerciceId: string; niveau: number },
): Promise<ElementSeanceVue> {
  await autoriser(prisma, acteur, patientId);
  await seanceDuPatient(prisma, patientId, seanceId);
  await exerciceVisible(prisma, acteur, d.exerciceId);
  const existant = await prisma.elementSeance.findUnique({
    where: { seanceId_exerciceId: { seanceId, exerciceId: d.exerciceId } },
  });
  if (existant?.retenu) throw erreurs.dejaDansSeance();
  try {
    const element = existant
      ? await prisma.elementSeance.update({
          where: { id: existant.id },
          data: { niveau: d.niveau, retenu: true },
          include: inclusionElement,
        })
      : await prisma.elementSeance.create({
          data: {
            seanceId,
            exerciceId: d.exerciceId,
            niveau: d.niveau,
            ordre: await prochainOrdre(prisma, seanceId),
            origine: "BIBLIOTHEQUE",
          },
          include: inclusionElement,
        });
    return versVue(element);
  } catch (erreur) {
    if (estDoublon(erreur)) throw erreurs.dejaDansSeance();
    throw erreur;
  }
}

/** Élément d'une séance en préparation de ce patient (sinon 404 / 409). */
async function elementDeSeance(
  prisma: Client,
  patientId: string,
  seanceId: string,
  elementId: string,
) {
  await seanceDuPatient(prisma, patientId, seanceId);
  const element = await prisma.elementSeance.findFirst({ where: { id: elementId, seanceId } });
  if (!element) throw erreurs.introuvable();
  return element;
}

/**
 * Accepter (`retenu: true`), changer le niveau, ou remplacer par un autre exercice.
 * Changer une proposition l'accepte : l'orthophoniste l'a choisie.
 */
export async function modifierElementSeance(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  seanceId: string,
  elementId: string,
  d: ModificationElementSeance,
): Promise<ElementSeanceVue> {
  await autoriser(prisma, acteur, patientId);
  const element = await elementDeSeance(prisma, patientId, seanceId, elementId);
  const remplace = d.exerciceId !== undefined && d.exerciceId !== element.exerciceId;
  if (remplace && d.exerciceId) {
    await exerciceVisible(prisma, acteur, d.exerciceId);
    const occupe = await prisma.elementSeance.findUnique({
      where: { seanceId_exerciceId: { seanceId, exerciceId: d.exerciceId } },
    });
    if (occupe) throw erreurs.dejaDansSeance();
  }
  try {
    const misAJour = await prisma.elementSeance.update({
      where: { id: element.id },
      data: {
        retenu: true,
        niveau: d.niveau ?? (remplace ? 1 : undefined),
        ...(remplace ? { exerciceId: d.exerciceId, origine: "BIBLIOTHEQUE", raison: null } : {}),
      },
      include: inclusionElement,
    });
    return versVue(misAJour);
  } catch (erreur) {
    if (estDoublon(erreur)) throw erreurs.dejaDansSeance();
    throw erreur;
  }
}

/** Retirer un exercice (ou refuser une proposition). */
export async function retirerElementSeance(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  seanceId: string,
  elementId: string,
) {
  await autoriser(prisma, acteur, patientId);
  const element = await elementDeSeance(prisma, patientId, seanceId, elementId);
  await prisma.elementSeance.delete({ where: { id: element.id } });
}

/**
 * « Proposer d'autres suggestions » : les suggestions affichées sont remplacées par
 * d'AUTRES exercices (même règles : pathologie, âge). Les exercices du plan ne bougent pas.
 * S'il n'en reste aucun autre, les suggestions actuelles sont gardées et `aucuneAutre` le dit.
 */
export async function reproposer(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  seanceId: string,
  maintenant = new Date(),
) {
  await autoriser(prisma, acteur, patientId);
  await seanceDuPatient(prisma, patientId, seanceId);
  const affichees = (
    await prisma.elementSeance.findMany({
      where: { seanceId, retenu: false },
      select: { exerciceId: true },
    })
  ).map((e) => e.exerciceId);
  const remplacees = await prisma
    .$transaction(async (tx) => {
      await tx.elementSeance.deleteMany({ where: { seanceId, retenu: false } });
      await insererPropositions(tx, acteur, patientId, seanceId, maintenant, affichees);
      const nouvelles = await tx.elementSeance.count({ where: { seanceId, retenu: false } });
      // Aucune autre suggestion possible : on annule (les suggestions affichées restent).
      if (nouvelles === 0 && affichees.length > 0) throw new AucuneAutre();
      return true;
    })
    .catch((e: unknown) => {
      if (e instanceof AucuneAutre) return false;
      throw e;
    });
  return { elements: await elementsDe(prisma, seanceId), aucuneAutre: !remplacees };
}

class AucuneAutre extends Error {}

/**
 * Nouvel ordre du plan de séance : la liste doit contenir exactement les exercices retenus
 * (les propositions en attente restent à la suite).
 */
export async function reordonnerSeance(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  seanceId: string,
  elementIds: string[],
) {
  await autoriser(prisma, acteur, patientId);
  await seanceDuPatient(prisma, patientId, seanceId);
  const retenus = (
    await prisma.elementSeance.findMany({ where: { seanceId, retenu: true }, select: { id: true } })
  ).map((e) => e.id);
  const memes =
    elementIds.length === retenus.length &&
    new Set(elementIds).size === elementIds.length &&
    elementIds.every((id) => retenus.includes(id));
  if (!memes) throw erreurs.donneesInvalides();
  await prisma.$transaction(
    elementIds.map((id, i) =>
      prisma.elementSeance.update({ where: { id }, data: { ordre: i + 1 } }),
    ),
  );
  // Les propositions en attente passent après le plan.
  const enAttente = await prisma.elementSeance.findMany({
    where: { seanceId, retenu: false },
    orderBy: { ordre: "asc" },
    select: { id: true },
  });
  await prisma.$transaction(
    enAttente.map((e, i) =>
      prisma.elementSeance.update({
        where: { id: e.id },
        data: { ordre: elementIds.length + i + 1 },
      }),
    ),
  );
  return elementsDe(prisma, seanceId);
}

/** Notes (pendant ou après la séance), points à reprendre, objectifs, matériel en plus. */
export async function modifierSeance(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  seanceId: string,
  d: ModificationSeance,
) {
  await autoriser(prisma, acteur, patientId);
  await seanceDuPatient(prisma, patientId, seanceId);
  const seance = await prisma.seance.update({
    where: { id: seanceId },
    data: {
      notes: d.notes,
      pointsAReprendre: d.pointsAReprendre,
      objectifs: d.objectifs,
      materiel: d.materiel,
    },
  });
  await journaliserAcces(prisma, {
    userId: acteur.id,
    patientId,
    section: "preparation",
    action: "MODIFICATION",
  });
  return {
    notes: seance.notes,
    pointsAReprendre: seance.pointsAReprendre,
    objectifs: seance.objectifs,
    materiel: seance.materiel,
  };
}

/**
 * Fin de séance : elle ne se modifie plus, ses notes et points à reprendre
 * alimentent le résumé de la suivante. Les propositions jamais acceptées sont retirées.
 * On peut prendre en même temps le prochain rendez-vous (fin du programme à la maison) :
 * s'il est refusé (jour, heure, créneau pris), la séance n'est pas terminée.
 */
export async function terminerSeance(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  seanceId: string,
  options: { rendezVous?: Creneau } = {},
  maintenant = new Date(),
) {
  await autoriser(prisma, acteur, patientId);
  await seanceDuPatient(prisma, patientId, seanceId);
  await prisma.$transaction(async (tx) => {
    if (options.rendezVous) {
      await prendreRendezVous(tx, acteur, patientId, options.rendezVous, maintenant);
    }
    await tx.elementSeance.deleteMany({ where: { seanceId, retenu: false } });
    await tx.seance.update({ where: { id: seanceId }, data: { termineeLe: maintenant } });
  });
  await journaliserAcces(prisma, {
    userId: acteur.id,
    patientId,
    section: "preparation",
    action: "MODIFICATION",
  });
}

// ─── Séances passées (Fiche) ───────────────────────────────────────────────

/**
 * Séances terminées du patient, de la plus récente à la plus ancienne, pour la zone
 * « Séances » de la Fiche : date, exercices faits, notes, points à reprendre, matériel.
 * À appeler après la lecture de la Fiche (déjà journalisée) : droits revérifiés ici.
 */
export async function listerSeancesPassees(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
) {
  await patientAutorise(prisma, acteur, patientId, "lire", "fiche", { journaliser: false });
  const seances = await prisma.seance.findMany({
    where: { patientId, termineeLe: { not: null } },
    orderBy: { date: "desc" },
    take: SEANCES_PASSEES,
    include: {
      elements: { where: { retenu: true }, orderBy: { ordre: "asc" }, include: inclusionElement },
    },
  });
  return seances.map((s) => {
    const exercices = s.elements.map(versVue);
    return {
      id: s.id,
      date: s.date,
      objectifs: s.objectifs,
      notes: s.notes,
      pointsAReprendre: s.pointsAReprendre,
      materielEnPlus: s.materiel,
      exercices: exercices.map((e) => ({
        titre: e.titre,
        niveau: e.niveau,
        consigne: e.consigne,
        dureeMinutes: e.dureeMinutes,
      })),
      materiel: materielSeance(exercices),
    };
  });
}
export type SeancePassee = Awaited<ReturnType<typeof listerSeancesPassees>>[number];

/**
 * « Réutiliser cette séance » (depuis la Fiche) : la préparation de la prochaine séance
 * est pré-remplie avec les exercices de la séance passée, aux mêmes niveaux, et ses
 * objectifs et son matériel en plus. Sans préparation en cours, elle est créée (sans
 * propositions). Avec une préparation en cours, les propositions en attente sont
 * remplacées ; les exercices déjà retenus et les notes sont gardés (rien n'est perdu).
 */
export async function reutiliserSeance(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  depuisSeanceId: string,
  maintenant = new Date(),
) {
  await autoriser(prisma, acteur, patientId);
  const source = await prisma.seance.findFirst({
    where: { id: depuisSeanceId, patientId, termineeLe: { not: null } },
    include: {
      elements: {
        where: { retenu: true },
        orderBy: { ordre: "asc" },
        include: { exercice: { select: { cabinetId: true } } },
      },
    },
  });
  if (!source) throw erreurs.introuvable();
  const seance = await seanceEnPreparation(prisma, acteur, patientId, maintenant, false);
  await prisma.$transaction(async (tx) => {
    await tx.elementSeance.deleteMany({ where: { seanceId: seance.id, retenu: false } });
    const presents = new Set(
      (await tx.elementSeance.findMany({ where: { seanceId: seance.id } })).map(
        (e) => e.exerciceId,
      ),
    );
    let ordre = await prochainOrdre(tx, seance.id);
    for (const e of source.elements) {
      if (presents.has(e.exerciceId)) continue;
      if (!can(acteur, "lire", { type: "exercice", cabinetId: e.exercice.cabinetId })) continue;
      await tx.elementSeance.create({
        data: {
          seanceId: seance.id,
          exerciceId: e.exerciceId,
          niveau: e.niveau,
          ordre: ordre++,
          origine: "COPIE",
        },
      });
    }
    await tx.seance.update({
      where: { id: seance.id },
      data: {
        objectifs: seance.objectifs ?? source.objectifs,
        materiel: seance.materiel ?? source.materiel,
      },
    });
  });
  await journaliserAcces(prisma, {
    userId: acteur.id,
    patientId,
    section: "preparation",
    action: "MODIFICATION",
  });
  return { seanceId: seance.id };
}

// ─── Fiche de séance (PDF) ─────────────────────────────────────────────────

/**
 * Fiche imprimable d'une séance (en préparation ou passée), produite sur NOTRE serveur :
 * aucun service externe. Seuls les exercices retenus y figurent. L'export est journalisé.
 */
export async function exporterFicheSeance(
  prisma: PrismaClient,
  acteur: Acteur,
  patientId: string,
  seanceId: string,
  maintenant = new Date(),
): Promise<{ pdf: Uint8Array; nomFichier: string }> {
  await autoriser(prisma, acteur, patientId);
  const seance = await seanceDuPatient(prisma, patientId, seanceId, false);
  const [patient, ortho, elements, precedente] = await Promise.all([
    prisma.patient.findUniqueOrThrow({
      where: { id: patientId },
      select: { prenom: true, nom: true, dateNaissance: true },
    }),
    seance.orthoId
      ? prisma.user.findUnique({
          where: { id: seance.orthoId },
          select: { prenom: true, nom: true },
        })
      : null,
    elementsDe(prisma, seanceId),
    derniereSeanceTerminee(prisma, patientId, seance.date),
  ]);
  const retenus = elements.filter((e) => e.retenu);
  const pdf = await ficheSeancePdf({
    patient: {
      prenom: patient.prenom,
      nom: patient.nom,
      age: ageEnAnnees(patient.dateNaissance, seance.date),
    },
    date: seance.date,
    professionnel: ortho ? `${ortho.prenom} ${ortho.nom}` : null,
    objectifs: seance.objectifs,
    pointsAReprendre: precedente?.pointsAReprendre
      ? { date: precedente.date, texte: precedente.pointsAReprendre }
      : null,
    exercices: retenus,
    materiel: materielSeance(retenus),
    materielEnPlus: seance.materiel,
    notes: seance.notes,
    creeLe: maintenant,
  });
  await journaliserAcces(prisma, {
    userId: acteur.id,
    patientId,
    section: "preparation",
    action: "EXPORT",
  });
  return { pdf, nomFichier: `fiche-seance-${jourLocal(seance.date).date}.pdf` };
}
