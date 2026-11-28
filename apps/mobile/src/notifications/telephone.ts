import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { t } from "@app/shared";

// Notifications du téléphone (Expo). Le texte reçu est toujours NEUTRE (« Vous avez un
// nouveau message ») : aucun prénom, aucune pathologie, aucun contenu.

export type EtatJeton =
  { etat: "ok"; jeton: string } | { etat: "refuse" } | { etat: "indisponible" };

/** Application ouverte : la notification s'affiche quand même, sans son ni pastille. */
export function configurerAffichageNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Demande l'autorisation (au moment où la personne active les notifications, pas avant)
 * et renvoie le jeton Expo du téléphone. Sans identifiant de projet Expo configuré
 * (EXPO_PUBLIC_EAS_PROJECT_ID), les notifications sont indisponibles.
 */
export async function demanderJetonTelephone(): Promise<EtatJeton> {
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
    ?.eas?.projectId;
  if (!projectId) return { etat: "indisponible" };
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: t("mobile.notifications.titre"),
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return { etat: "refuse" };
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return { etat: "ok", jeton: data };
  } catch {
    return { etat: "indisponible" };
  }
}
