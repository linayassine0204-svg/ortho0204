import { notFound } from "next/navigation";
import { t } from "@app/shared";
import { lireConfig } from "@/lib/serveur/config";
import { lireBoiteLocale } from "@/lib/serveur/notifications/canaux";
import { orthoConnecte } from "@/lib/serveur/session-page";

export const dynamic = "force-dynamic";

// Boîte locale : e-mails et notifications capturés en développement (rien ne part vraiment).
// CETTE PAGE N'EXISTE PAS EN PRODUCTION.
export default async function BoiteLocalePage() {
  if (lireConfig().production) notFound();
  await orthoConnecte();
  const captures = await lireBoiteLocale();
  const B = "web.boiteLocale";
  return (
    <main className="contenu">
      <h1>{t(`${B}.titre`)}</h1>
      <p className="aide">{t(`${B}.aide`)}</p>
      {captures.length === 0 ? (
        <p className="carte">{t(`${B}.vide`)}</p>
      ) : (
        <ol className="boite-locale">
          {captures.map((c) => (
            <li key={c.id} className="carte">
              <p>
                <strong>{c.canal === "EMAIL" ? t(`${B}.email`) : t(`${B}.push`)}</strong> ·{" "}
                <span className="discret">
                  {new Date(c.creeLe).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} ·{" "}
                  {c.canal === "EMAIL"
                    ? t(`${B}.a`, { destinataire: c.destinataire })
                    : t(`${B}.appareils`, { n: c.destinataire })}
                </span>
              </p>
              <p className="boite-titre">{c.titre}</p>
              <pre className="boite-texte">{c.texte}</pre>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
