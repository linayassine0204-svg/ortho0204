import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { TexteEmail, TextePush } from "@app/shared";

// Canaux d'envoi. Le TEXTE est toujours neutre (packages/shared/src/notifications.ts) :
// aucun canal ne reçoit de prénom, de pathologie ni de contenu de message.
// - Développement : « boîte locale » (fichiers dans un dossier non versionné), rien ne part.
// - Production : push par le service d'Expo (jeton + texte neutre seulement, aucun
//   identifiant de patient) ; e-mail : aucun prestataire branché tant qu'il n'est pas
//   choisi (hébergé en France), l'envoi est alors inactif.

export interface Expediteur {
  envoyer(destinataire: string, texte: TexteEmail): Promise<{ envoye: boolean }>;
}

export interface ResultatPush {
  envoye: boolean;
  /** Jetons refusés par le service (téléphone désinstallé…) : à oublier. */
  jetonsInvalides: string[];
}

export interface EnvoyeurPush {
  envoyer(jetons: string[], texte: TextePush, type: string): Promise<ResultatPush>;
}

export interface Canaux {
  email: Expediteur;
  push: EnvoyeurPush;
}

// ─── Boîte locale (développement) ──────────────────────────────────────────

export interface Capture {
  id: string;
  canal: "EMAIL" | "PUSH";
  creeLe: string;
  /** E-mail : adresse ; push : nombre de téléphones. */
  destinataire: string;
  titre: string;
  texte: string;
}

export const dossierBoiteLocale = () =>
  resolve(process.env.BOITE_LOCALE_DOSSIER ?? ".boite-locale");

async function capturer(c: Omit<Capture, "id" | "creeLe">) {
  const dossier = dossierBoiteLocale();
  await mkdir(dossier, { recursive: true, mode: 0o700 });
  const creeLe = new Date().toISOString();
  const id = randomUUID();
  const capture: Capture = { id, creeLe, ...c };
  await writeFile(
    join(dossier, `${creeLe.replace(/[:.]/g, "-")}-${id}.json`),
    JSON.stringify(capture, null, 2),
    {
      mode: 0o600,
    },
  );
}

/** Captures de la boîte locale, les plus récentes d'abord. */
export async function lireBoiteLocale(limite = 100): Promise<Capture[]> {
  const dossier = dossierBoiteLocale();
  let fichiers: string[];
  try {
    fichiers = (await readdir(dossier)).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }
  fichiers.sort().reverse();
  return Promise.all(
    fichiers
      .slice(0, limite)
      .map(async (f) => JSON.parse(await readFile(join(dossier, f), "utf8")) as Capture),
  );
}

export const expediteurLocal: Expediteur = {
  async envoyer(destinataire, texte) {
    await capturer({ canal: "EMAIL", destinataire, titre: texte.sujet, texte: texte.texte });
    return { envoye: true };
  },
};

export const pushLocal: EnvoyeurPush = {
  async envoyer(jetons, texte) {
    await capturer({
      canal: "PUSH",
      destinataire: String(jetons.length),
      titre: texte.titre,
      texte: texte.corps,
    });
    return { envoye: true, jetonsInvalides: [] };
  },
};

// ─── Inactif ───────────────────────────────────────────────────────────────

/** N'envoie rien et n'écrit rien dans les journaux. */
export const expediteurInactif: Expediteur = { envoyer: async () => ({ envoye: false }) };
export const pushInactif: EnvoyeurPush = {
  envoyer: async () => ({ envoye: false, jetonsInvalides: [] }),
};

// ─── Expo (production) ─────────────────────────────────────────────────────

const URL_EXPO = "https://exp.host/--/api/v2/push/send";

/**
 * Push par le service d'Expo. Il ne reçoit que le jeton du téléphone, le texte neutre et le
 * TYPE d'envoi (pour ouvrir le bon onglet) : aucun identifiant de patient ni de compte.
 */
export function pushExpo(jetonAcces?: string, fetcher: typeof fetch = fetch): EnvoyeurPush {
  return {
    async envoyer(jetons, texte, type) {
      if (jetons.length === 0) return { envoye: false, jetonsInvalides: [] };
      const reponse = await fetcher(URL_EXPO, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(jetonAcces ? { Authorization: `Bearer ${jetonAcces}` } : {}),
        },
        body: JSON.stringify(
          jetons.map((to) => ({
            to,
            title: texte.titre,
            body: texte.corps,
            sound: "default",
            data: { type },
          })),
        ),
      });
      if (!reponse.ok) throw new Error(`Service de push : statut ${reponse.status}`);
      const corps = (await reponse.json()) as {
        data?: { status: string; details?: { error?: string } }[];
      };
      const jetonsInvalides = (corps.data ?? [])
        .map((r, i) =>
          r.status === "error" && r.details?.error === "DeviceNotRegistered" ? jetons[i] : null,
        )
        .filter((j): j is string => Boolean(j));
      return { envoye: (corps.data ?? []).some((r) => r.status === "ok"), jetonsInvalides };
    },
  };
}

/**
 * Canaux selon l'environnement :
 * - EMAIL_MODE : « local » (défaut hors production) ou « inactif » (défaut en production) ;
 * - PUSH_MODE : « local » (défaut hors production), « expo », ou « inactif » (défaut en
 *   production). La boîte locale est refusée en production.
 */
export function canaux(env: Record<string, string | undefined> = process.env): Canaux {
  const production = env.NODE_ENV === "production";
  const emailMode = env.EMAIL_MODE ?? (production ? "inactif" : "local");
  const pushMode = env.PUSH_MODE ?? (production ? "inactif" : "local");
  return {
    email: emailMode === "local" && !production ? expediteurLocal : expediteurInactif,
    push:
      pushMode === "expo"
        ? pushExpo(env.EXPO_ACCESS_TOKEN)
        : pushMode === "local" && !production
          ? pushLocal
          : pushInactif,
  };
}
