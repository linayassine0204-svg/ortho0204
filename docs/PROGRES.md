# Progrès à la maison

Sous-partie `/patients/[id]/progres` (anciennement « Suivi », `/suivi` y renvoie). Elle montre
**des chiffres** sur ce qui a été fait à la maison ; **l'orthophoniste les interprète**. Aucun
diagnostic ni conclusion automatique, aucune comparaison entre patients.

## L'écran

- **Période** : 4, 6 (par défaut) ou 12 semaines, semaine en cours comprise. Les chiffres sont
  **arrêtés à hier** (les exercices du jour ne sont peut-être pas encore faits).
- **Deux chiffres clés** :
  - **taux de réalisation** : exercices faits / exercices prévus (jamais plus de 100 %) ;
  - **ressenti moyen** : 1 = facile, 2 = moyen, 3 = difficile, avec la répartition.
- **Exercices faits par semaine** (barres). Le trait marque les exercices prévus. Une **semaine
  creuse** (moins de la moitié des exercices prévus faits) est en **ambre hachuré**, et nommée
  « semaine creuse » sous la barre : jamais signalée par la couleur seule. Survol ou clavier :
  infobulle avec les chiffres exacts. Un tableau « Détail par semaine » donne tous les nombres.
- **Scores par exercice et par niveau** : moyenne sur la période, nombre de réalisations notées, et
  petite courbe du score moyen semaine après semaine (sans flèche ni jugement).
- Patient sans programme envoyé : un message, aucun chiffre.

## Règles (fonctions pures, `packages/shared/src/progres.ts`)

- **Prévus** : calculés à partir des **versions envoyées** du programme (`VersionProgramme`), en
  vigueur chaque jour : rien avant le premier envoi ; jours fixés → ces jours-là ; sinon « N fois par
  semaine » au prorata des jours.
- **Faits** : réalisations « fait » de la période.
- **Semaine creuse** : prévus > 0 et faits < 50 % des prévus (`SEUIL_SEMAINE_CREUSE`).
- **Scores** : part du « sur N » (score / scoreMax), au **niveau du moment** de la réalisation.

## Alerte d'inactivité

- Réglée **pour le cabinet** dans « Réglages du cabinet » : nombre de jours (1 à 90, **10 par
  défaut**).
- Alerte quand **aucun exercice n'a été fait** à la maison depuis ce nombre de jours ou plus,
  compté depuis le dernier exercice fait (à défaut, depuis le premier envoi du programme en cours).
  Patient sans programme envoyé : pas d'alerte (rien n'était attendu).
- Visible dans la **liste des patients** (« Rien à la maison depuis 11 j ») et en haut de **toutes
  les sous-parties du dossier**, avec un lien vers Progrès.
- Seed : Tom n'a plus rien fait depuis 11 jours, l'alerte s'affiche ; Léa a fait des exercices hier.

## Droits et journal

`can()`, section `progres` : orthophoniste du cabinet ; parent relié avec consentement (CLAUDE.md :
le parent voit la progression de son enfant). Autre compte : 404. Chaque lecture est journalisée
(`LECTURE`, section `progres`).

## API

| Route                                             | Rôle                                                   |
| ------------------------------------------------- | ------------------------------------------------------ |
| `GET /api/patients/:id/progres?semaines=4\|6\|12` | progrès sur la période (6 semaines par défaut), alerte |
| `PUT /api/cabinet/reglages`                       | `joursAlerteInactivite` (1 à 90)                       |

## Reste à faire (hors tâche 12)

- Écran de progression dans l'application des familles (l'API le permet déjà).
