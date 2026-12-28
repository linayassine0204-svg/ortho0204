/** Message (erreur, succès ou information), annoncé aux lecteurs d'écran. */
export function Message({
  type,
  texte,
}: {
  type: "erreur" | "succes" | "info";
  texte: string | null;
}) {
  if (!texte) return null;
  return (
    <p className={`message message-${type}`} role={type === "erreur" ? "alert" : "status"}>
      {texte}
    </p>
  );
}
