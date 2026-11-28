/* eslint-disable no-console -- bilan de la tâche planifiée : seulement des nombres, jamais de contenu */
// Tâche planifiée des notifications : rappels, nouveaux conseils, nouveaux messages,
// alertes d'inactivité.
//   pnpm notifications          → une passe (à lancer chaque minute par l'hébergeur : cron)
//   pnpm notifications --boucle → une passe par minute (développement)
// En développement, rien ne part vraiment : tout est capturé dans .boite-locale/
// (page /dev/boite-locale). Aucun contenu dans les journaux : seulement des nombres.
import { resolve } from "node:path";
import { config } from "dotenv";

config({ path: resolve(import.meta.dirname, "../../../.env"), quiet: true });

const { db } = await import("../lib/serveur/db");
const { canaux } = await import("../lib/serveur/notifications/canaux");
const { traiterNotifications } = await import("../lib/serveur/notifications/taches");

async function passe() {
  const bilan = await traiterNotifications(db(), canaux());
  console.log(
    `[notifications] ${new Date().toISOString()} planifiés ${bilan.planifies}, envoyés ${bilan.envoyes}, ignorés ${bilan.ignores}, échecs ${bilan.echecs}`,
  );
}

if (process.argv.includes("--boucle")) {
  await passe();
  setInterval(
    () => void passe().catch(() => console.error("[notifications] passe échouée")),
    60_000,
  );
} else {
  await passe();
  await db().$disconnect();
}
