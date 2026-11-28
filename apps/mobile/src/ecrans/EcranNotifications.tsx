import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { JOURS, t, type Jour, type Preferences } from "@app/shared";
import { Bouton } from "../composants/Bouton";
import { Message } from "../composants/Message";
import { Titre } from "../composants/Titre";
import type { ServiceNotifications } from "../donnees/notifications";
import { fontSizes, palette, police, rayon, TAILLE_TACTILE } from "../theme";

const HEURES = Array.from({ length: 29 }, (_, i) => {
  const m = 7 * 60 + i * 30; // 07:00 → 21:00
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

interface Props {
  service: ServiceNotifications;
  /** Parent : conseils ; patient adulte : pas d'onglet Conseils. */
  avecConseils: boolean;
  /** Messagerie activée pour au moins un patient du compte. */
  avecMessages: boolean;
  onRetour: () => void;
}

/** Préférences de notification : ce téléphone, rappel d'exercices, conseils, messages, e-mails. */
export function EcranNotifications({ service, avecConseils, avecMessages, onRetour }: Props) {
  const [p, setP] = useState<Preferences | null>(null);
  const [telephone, setTelephone] = useState(false);
  const [message, setMessage] = useState<{
    type: "erreur" | "succes" | "info";
    texte: string;
  } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    let actif = true;
    Promise.all([service.lire(), service.telephoneActif()])
      .then(([prefs, tel]) => {
        if (!actif) return;
        setP(prefs);
        setTelephone(tel);
      })
      .catch(() => setMessage({ type: "erreur", texte: t("mobile.erreurs.reseau") }));
    return () => {
      actif = false;
    };
  }, [service]);

  if (!p) {
    return (
      <View style={styles.page}>
        {message ? (
          <Message type={message.type} texte={message.texte} />
        ) : (
          <ActivityIndicator
            color={palette.vert}
            accessibilityLabel={t("mobile.commun.chargement")}
          />
        )}
        <Bouton libelle={t("mobile.notifications.retour")} onPress={onRetour} variante="discret" />
      </View>
    );
  }

  const changer = (partiel: Partial<Preferences>) => {
    setP({ ...p, ...partiel });
    setMessage(null);
  };
  const basculerJour = (j: Jour) =>
    changer({
      rappelJours: p.rappelJours.includes(j)
        ? p.rappelJours.filter((x) => x !== j)
        : JOURS.filter((x) => x === j || p.rappelJours.includes(x)),
      rappelHeure: p.rappelHeure ?? "18:00",
    });

  async function basculerTelephone(actif: boolean) {
    setMessage(null);
    if (!actif) {
      await service.desactiverTelephone();
      setTelephone(false);
      return;
    }
    const etat = await service.activerTelephone().catch(() => "indisponible" as const);
    if (etat === "ok") setTelephone(true);
    else
      setMessage({
        type: "info",
        texte:
          etat === "refuse"
            ? t("mobile.notifications.telephoneRefuse")
            : t("mobile.notifications.telephoneIndisponible"),
      });
  }

  async function enregistrer() {
    if (!p) return;
    setEnvoi(true);
    try {
      setP(
        await service.enregistrer({
          toutCouper: p.toutCouper,
          rappelJours: p.rappelJours,
          rappelHeure: p.rappelHeure,
          pushConseils: p.pushConseils,
          pushMessages: p.pushMessages,
          emails: p.emails,
        }),
      );
      setMessage({ type: "succes", texte: t("mobile.notifications.enregistre") });
    } catch (e) {
      setMessage({ type: "erreur", texte: e instanceof Error ? e.message : t("erreurs.inconnue") });
    } finally {
      setEnvoi(false);
    }
  }

  const coupe = p.toutCouper;
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Bouton libelle={t("mobile.notifications.retour")} onPress={onRetour} variante="discret" />
      <Titre>{t("mobile.notifications.titre")}</Titre>
      <Text style={styles.aide}>{t("mobile.notifications.aide")}</Text>

      <Ligne
        libelle={t("mobile.notifications.telephone")}
        valeur={telephone}
        onChange={basculerTelephone}
      />
      <Ligne
        libelle={t("mobile.notifications.toutCouper")}
        valeur={coupe}
        onChange={(v) => changer({ toutCouper: v })}
      />

      <View style={[styles.bloc, coupe && styles.inactif]}>
        <Text style={styles.sousTitre}>{t("mobile.notifications.rappel")}</Text>
        <Text style={styles.libelle}>{t("mobile.notifications.jours")}</Text>
        <View style={styles.puces}>
          {JOURS.map((j) => (
            <Puce
              key={j}
              libelle={t(`web.programme.joursCourts.${j}`)}
              accessibilityLabel={t(`web.programme.joursLongs.${j}`)}
              actif={p.rappelJours.includes(j)}
              desactive={coupe}
              onPress={() => basculerJour(j)}
            />
          ))}
        </View>
        {p.rappelJours.length === 0 ? (
          <Text style={styles.aide}>{t("mobile.notifications.sansRappel")}</Text>
        ) : (
          <>
            <Text style={styles.libelle}>{t("mobile.notifications.heure")}</Text>
            <ScrollView horizontal contentContainerStyle={styles.puces}>
              {HEURES.map((h) => (
                <Puce
                  key={h}
                  libelle={h}
                  actif={p.rappelHeure === h}
                  desactive={coupe}
                  onPress={() => changer({ rappelHeure: h })}
                />
              ))}
            </ScrollView>
          </>
        )}
        {avecConseils && (
          <Ligne
            libelle={t("mobile.notifications.conseils")}
            valeur={p.pushConseils}
            desactive={coupe}
            onChange={(v) => changer({ pushConseils: v })}
          />
        )}
        {avecMessages && (
          <Ligne
            libelle={t("mobile.notifications.messages")}
            valeur={p.pushMessages}
            desactive={coupe}
            onChange={(v) => changer({ pushMessages: v })}
          />
        )}
        <Ligne
          libelle={t("mobile.notifications.emails")}
          valeur={p.emails}
          desactive={coupe}
          onChange={(v) => changer({ emails: v })}
        />
      </View>

      {message && <Message type={message.type} texte={message.texte} />}
      <Bouton
        libelle={t("mobile.notifications.enregistrer")}
        onPress={enregistrer}
        occupe={envoi}
      />
    </ScrollView>
  );
}

function Ligne({
  libelle,
  valeur,
  onChange,
  desactive = false,
}: {
  libelle: string;
  valeur: boolean;
  onChange: (v: boolean) => void;
  desactive?: boolean;
}) {
  return (
    <View style={styles.ligne}>
      <Text style={styles.libelleLigne}>{libelle}</Text>
      <Switch
        accessibilityLabel={libelle}
        value={valeur}
        disabled={desactive}
        onValueChange={onChange}
        trackColor={{ true: palette.vert, false: palette.bordure }}
      />
    </View>
  );
}

function Puce({
  libelle,
  actif,
  onPress,
  desactive,
  accessibilityLabel,
}: {
  libelle: string;
  actif: boolean;
  onPress: () => void;
  desactive: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? libelle}
      accessibilityState={{ checked: actif, disabled: desactive }}
      disabled={desactive}
      onPress={onPress}
      style={[styles.puce, actif && styles.puceActive]}
    >
      <Text style={[styles.texte, actif && styles.texteActif]}>{libelle}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12 },
  aide: { fontFamily: police, fontSize: fontSizes.corps, color: palette.texteDiscret },
  bloc: { gap: 10 },
  inactif: { opacity: 0.5 },
  sousTitre: {
    fontFamily: police,
    fontSize: fontSizes.intermediaire,
    fontWeight: "700",
    color: palette.titre,
  },
  libelle: {
    fontFamily: police,
    fontSize: fontSizes.corps,
    fontWeight: "600",
    color: palette.texte,
  },
  ligne: {
    minHeight: TAILLE_TACTILE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  libelleLigne: { flex: 1, fontFamily: police, fontSize: fontSizes.corps, color: palette.texte },
  puces: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  puce: {
    minHeight: 48,
    minWidth: 56,
    paddingHorizontal: 12,
    borderRadius: rayon,
    borderWidth: 2,
    borderColor: palette.vert,
    alignItems: "center",
    justifyContent: "center",
  },
  puceActive: { backgroundColor: palette.vert },
  texte: {
    fontFamily: police,
    fontSize: fontSizes.corps,
    color: palette.vertFonce,
    fontWeight: "600",
  },
  texteActif: { color: palette.fond },
});
