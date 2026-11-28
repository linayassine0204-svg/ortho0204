# Notifications et e-mails

Prévenir au bon moment, **sans jamais de donnée de santé** dans une notification ou un e-mail.

## Textes : neutres et fixes

Les fonctions `textePush(type)` et `texteEmail(type, lien)` (`packages/shared/src/notifications.ts`)
**ne reçoivent aucune donnée du patient** : seulement le type d'envoi et, pour l'e-mail, un lien
vers le site. Elles ne peuvent donc rien laisser passer. Le métier n'y figure pas non plus (il
révélerait un suivi de santé). Un test vérifie qu'aucun prénom, aucune pathologie ni le métier
n'apparaissent.

| Envoi               | Push                              | E-mail                                                                                 |
| ------------------- | --------------------------------- | -------------------------------------------------------------------------------------- |
| Rappel d'exercices  | « C'est l'heure des exercices. »  | « Rappel » + lien                                                                      |
| Nouveau conseil     | « Vous avez un nouveau conseil. » | « Un nouveau conseil vous attend » + lien                                              |
| Nouveau message     | « Vous avez un nouveau message. » | jamais (le contenu ne part pas par e-mail)                                             |
| Invitation          | —                                 | « Votre invitation » + lien (à usage unique)                                           |
| Alerte d'inactivité | —                                 | à l'orthophoniste : « Des patients sont à recontacter » + lien vers la liste, sans nom |

Le push envoie au service d'Expo seulement le jeton du téléphone, ce texte et le type d'envoi :
**aucun identifiant de patient ni de compte**. La file d'envois ne stocke aucun texte.

## Préférences

Chacun règle les siennes (`PreferencesNotification`) :

- **famille** (application, rubrique « Notifications », ou espace famille du site) : ce téléphone,
  rappel d'exercices (jours et heure, heure de Paris ; aucun rappel tant qu'aucun jour n'est choisi),
  nouveau conseil, nouveau message, e-mails ;
- **orthophoniste** (« Réglages du cabinet », bloc « Mes notifications ») : e-mails, alerte
  d'inactivité ;
- **« Tout couper »** arrête tout (sauf l'invitation, qui crée le compte).

Le téléphone n'est inscrit qu'au moment où la personne active les notifications (autorisation
demandée à ce moment-là), et retiré à la déconnexion.

## Tâche planifiée

`pnpm notifications` (une passe) ou `pnpm notifications:boucle` (une passe par minute, en
développement). En production : l'hébergeur lance `pnpm notifications` chaque minute (cron).

1. **Planifier** (file `EnvoiNotification`, clé unique : jamais deux fois la même chose) :
   - rappels dus : jour choisi, heure passée depuis moins de 2 h, un par jour ;
   - nouveaux conseils (y compris les envois hebdomadaires arrivés à échéance) et nouveaux messages
     de l'orthophoniste des dernières 48 h ;
   - alertes d'inactivité (règle de la tâche 12, seuil du cabinet) : une par épisode d'inactivité.
2. **Envoyer**, après **revérification au moment de l'envoi** : préférences, lien avec le patient,
   consentement, **messagerie encore activée** (sinon : ignoré). Les alertes d'un orthophoniste partent
   en un seul e-mail. Trois essais au plus ; plus rien après 48 h. Les journaux ne contiennent que
   des nombres.

## Développement : rien ne part

`EMAIL_MODE=local` et `PUSH_MODE=local` (par défaut hors production) : tout est capturé dans
`apps/web/.boite-locale/` (non versionné) et lisible sur **`/dev/boite-locale`** (connecté en
orthophoniste ; page absente en production). Le seed donne au parent de Léa un rappel en semaine à
18 h et un téléphone fictif.

Pour voir un rappel tout de suite : régler l'heure du rappel du parent de Léa sur l'heure actuelle
(jour d'aujourd'hui), puis `pnpm notifications`.

## Production

- Push : `PUSH_MODE=expo` (et `EXPO_ACCESS_TOKEN` si besoin, en variable d'environnement). Côté
  application : `EXPO_PUBLIC_EAS_PROJECT_ID`. Le service d'Expo (puis Apple et Google) n'est pas
  hébergé HDS : il ne reçoit **que** le jeton et le texte neutre.
- E-mail : `EMAIL_MODE=inactif` tant qu'aucun prestataire hébergé en France n'est choisi ; il
  recevra seulement l'adresse et le texte neutre.
- La boîte locale est refusée en production.

## API

| Route                                         | Rôle                                        |
| --------------------------------------------- | ------------------------------------------- |
| `GET`, `PUT /api/notifications/preferences`   | préférences du compte connecté              |
| `POST`, `DELETE /api/notifications/appareils` | inscrire / retirer ce téléphone `{ jeton }` |

## Reste à faire

- Brancher un prestataire d'e-mail hébergé en France.
- Ouvrir directement le bon onglet de l'application au toucher d'une notification (le type est
  déjà transmis).
