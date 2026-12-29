# Base de données

Le schéma technique est dans `packages/db/prisma/schema.prisma`. Cette page l'explique en mots simples.

## Vue d'ensemble

```mermaid
erDiagram
    Cabinet ||--o{ User : "compte"
    Cabinet ||--o{ Patient : "suit"
    User ||--o{ LienTuteur : "parent de"
    Patient ||--o{ LienTuteur : "enfant de"
    User |o--o| Patient : "compte du patient adulte"
    Patient ||--o{ PatientPathologie : "a"
    Categorie ||--o{ PatientPathologie : "pathologie"
    Patient ||--o| ReglagePatient : "exception messagerie"
    User ||--o{ Consentement : "donne"
    Categorie ||--o{ Exercice : "range"
    Exercice ||--|{ NiveauExercice : "3 niveaux"
    Patient ||--o{ Programme : "reçoit"
    Programme ||--|{ ElementProgramme : "contient"
    Exercice ||--o{ ElementProgramme : "utilisé dans"
    ElementProgramme ||--o{ Realisation : "fait le"
    Realisation ||--o{ Enregistrement : "audio"
    Conseil ||--o{ ConseilEtiquette : "étiquettes"
    Categorie ||--o{ ConseilEtiquette : ""
    Conseil ||--o{ EnvoiConseil : "envoyé"
    Patient ||--o{ EnvoiConseil : "reçoit"
    Conseil ||--o{ PlanConseil : "planifié"
    PlanConseil ||--o{ EnvoiConseil : "crée"
    Patient ||--o{ Seance : "a"
    Seance ||--o{ ElementSeance : "contient"
    Patient ||--o{ Bilan : "a"
    Patient ||--o{ FilMessages : "a"
    FilMessages ||--o{ Message : "contient"
    Message ||--o{ PieceJointe : "joint"
```

`JournalAcces` n'est relié à rien, exprès : voir plus bas.

## Les tables

### Cabinet et comptes

| Table                    | Ce qu'elle contient                                                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cabinet**              | Le cabinet (nom) et le grand interrupteur « messagerie activée oui/non », les horaires de réponse affichés aux familles et le nombre de jours de l'alerte d'inactivité (10 par défaut). |
| **User** (`utilisateur`) | Un compte : e-mail, mot de passe **haché** (jamais en clair), rôle (`ORTHO`, `PARENT` ou `PATIENT_ADULT`), cabinet.                                                                     |
| **LienTuteur**           | « Ce parent est responsable de cet enfant ». Un enfant peut avoir plusieurs parents, un parent plusieurs enfants. C'est ce lien qui décidera de ce qu'un parent a le droit de voir.     |
| **Consentement**         | Qui a accepté quoi (conditions, données de santé, messagerie, audio), avec quelle version du texte, quand, et s'il l'a retiré (avec la date du retrait).                                |

### Connexion (voir [AUTHENTIFICATION.md](./AUTHENTIFICATION.md))

| Table                  | Ce qu'elle contient                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Session**            | Une session ouverte (web, ou jeton mobile). Seule l'**empreinte** du jeton est stockée, avec expiration et révocation. |
| **Invitation**         | Lien d'invitation d'un parent ou d'un patient : e-mail, rôle, expiration, date d'utilisation (usage unique).           |
| **TentativeConnexion** | Tentatives comptées pour limiter les essais. Clé = empreinte (jamais l'e-mail ou l'IP en clair).                       |

### Patients

| Table                 | Ce qu'elle contient                                                                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Patient**           | Prénom, nom, date de naissance, médecin prescripteur, notes, cabinet. Un patient adulte a en plus un lien vers **son propre compte** ; un enfant n'en a pas (il utilise le compte de son parent). |
| **PatientPathologie** | Les pathologies du patient (lien vers les catégories). Un patient peut en avoir plusieurs.                                                                                                        |
| **Document**          | Un fichier joint à la Fiche (ordonnance, compte rendu…) : nom affiché, type, taille, clé de stockage. Le fichier lui-même est chez l'hébergeur.                                                   |
| **ReglagePatient**    | Exception à la messagerie du cabinet pour un patient : `oui`, `non`, ou vide = suit le cabinet.                                                                                                   |

**Règle messagerie** : activée pour un patient = réglage du patient s'il existe, sinon réglage du cabinet.

### Bibliothèque

| Table              | Ce qu'elle contient                                                                                                                                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Categorie**      | Une pathologie (Langage écrit, Bégaiement, Voix…). Sert à ranger les exercices, à décrire les patients et à étiqueter les conseils.                                                                                                                                      |
| **Exercice**       | Titre, description, âge min/max, durée, matériel, et l'**aperçu** (image + consigne courte) visible sans ouvrir la fiche. Un exercice est commun à tous, ou propre à un cabinet (avec son auteur). L'étiquette « à valider » marque un exemple non vérifié médicalement. |
| **Favori**         | Exercice marqué comme favori par un orthophoniste (favoris personnels).                                                                                                                                                                                                  |
| **NiveauExercice** | Les 3 niveaux d'un exercice (1, 2, 3), chacun avec sa consigne. La base refuse un niveau 0 ou 4, ou deux fois le même niveau.                                                                                                                                            |

### Programme et suivi à la maison

| Table                | Ce qu'elle contient                                                                                                                                                                                                                                                                                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Programme**        | Le programme d'exercices d'un patient (titre, dates, actif ou non, auteur).                                                                                                                                                                                                                                                                     |
| **ElementProgramme** | Une ligne du programme : quel exercice, quel niveau (1 à 3), combien de fois par semaine (1 à 7), quels jours, le mot pour la famille, et la date de retrait éventuelle (l'historique est gardé).                                                                                                                                               |
| **VersionProgramme** | Une version **envoyée** du programme : copie figée de son contenu (numéro, date, auteur) et « à faire jusqu'au » (jour du prochain rendez-vous). La famille voit la dernière.                                                                                                                                                                   |
| **Realisation**      | Une fois où l'exercice a été fait (ou non) : date, fait oui/non, ressenti (facile, moyen, difficile), score « sur N » si l'exercice en prévoit un (`Exercice.scoreMax`, ex. 7 sur 10), niveau de l'exercice à ce moment-là (scores par niveau des bilans), identifiant du téléphone (`idClient`) qui empêche les doublons à la synchronisation. |
| **Enregistrement**   | Un fichier audio lié à une réalisation. La base ne garde que la **référence** du fichier, pas le fichier lui-même (il sera stocké chez l'hébergeur HDS).                                                                                                                                                                                        |

### Conseils

| Table                | Ce qu'elle contient                                                                                                                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Conseil**          | Soit un **modèle pré-fait** (blocs « À faire » / « À éviter », tranche d'âge, étiquettes de pathologie, « à valider »), soit la **copie envoyée** à un patient (telle quelle, modifiée ou écrite de zéro). |
| **ConseilEtiquette** | Les pathologies auxquelles un modèle de conseil s'applique.                                                                                                                                                |
| **PlanConseil**      | Quand envoyer un conseil à un patient : une fois (maintenant ou à une date) ou chaque semaine, prochain envoi prévu.                                                                                       |
| **EnvoiConseil**     | Un envoi à la famille (un par occurrence d'une répétition) : quand, et quand / par quel parent il a été lu (« J'ai compris »).                                                                             |

### Séances et bilans

| Table             | Ce qu'elle contient                                                                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Seance**        | Date, objectifs, matériel en plus, notes, points à reprendre, date de fin. **Une seule séance en préparation** (sans date de fin) par patient.                                                                  |
| **ElementSeance** | Exercice d'une séance, au niveau choisi : proposé par les règles (en attente tant qu'il n'est pas accepté), ajouté depuis la bibliothèque, ou copié d'une séance passée. Un exercice une seule fois par séance. |
| **RendezVous**    | Rendez-vous de l'agenda : patient, orthophoniste, début, durée (15 min à 3 h). Aucune note. Le prochain est la fin du programme à la maison.                                                                    |
| **Bilan**         | Bilan, compte rendu de séance ou courrier : titre, modèle, période, destinataire, **parties** (automatiques ou à écrire, en JSON), partage avec la famille (**désactivé par défaut**). Voir `BILANS.md`.        |

### Messagerie

| Table             | Ce qu'elle contient                                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| **FilMessages**   | La conversation d'un patient : **une seule par patient** (avec ses parents, ou avec lui s'il est majeur).  |
| **Message**       | Un message du fil : auteur, texte, date d'envoi, date de lecture.                                          |
| **ReponseRapide** | Modèle de message du cabinet pour les questions qui reviennent.                                            |
| **PieceJointe**   | Photo ou message vocal joint à un message : type réel contrôlé, taille, durée d'un vocal, clé de stockage. |

### Traçabilité

| Table            | Ce qu'elle contient                                                                  |
| ---------------- | ------------------------------------------------------------------------------------ |
| **JournalAcces** | Qui a consulté quel dossier patient, quand, et quelle partie. Aucun contenu médical. |

## Que se passe-t-il quand on supprime ?

- **Un patient** : tout ce qui le concerne disparaît : programmes, lignes de programme, réalisations, enregistrements, séances, bilans, conseils personnalisés et envois, conversations, messages, pièces jointes, liens avec ses parents, pathologies, réglage.
- **Deux exceptions, conservées après la suppression d'un patient** :
  - le **journal d'accès** (il n'a volontairement aucun lien technique avec les autres tables) ;
  - les **preuves de consentement** (le lien vers le patient est vidé, la preuve reste rattachée au compte qui a consenti).
- **Un parent** : ses liens tuteurs disparaissent ; l'enfant et son dossier restent.
- **Le compte d'un patient adulte** : le dossier reste, il n'est simplement plus relié à un compte.
- **Un orthophoniste** : ses séances, bilans et programmes restent (l'auteur devient « inconnu »).
- **Interdit tant qu'ils sont utilisés** : supprimer un cabinet qui a des patients ou des comptes, une catégorie utilisée, ou un exercice présent dans un programme.

## Données fictives (seed)

`pnpm db:seed` vide la base puis crée :

- 1 cabinet fictif (messagerie activée) et 1 orthophoniste ;
- 3 patients : **Léa, 7 ans** (1 parent), **Tom, 9 ans** (2 parents), **Paul, adulte** avec son propre compte (messagerie désactivée pour lui) ;
- 7 catégories, 21 exercices d'exemple à 3 niveaux (tous « à valider par un orthophoniste »), 16 conseils pré-faits (tous « à valider par un orthophoniste ») ;
- des conseils envoyés : à Léa chaque semaine (un envoi lu), à Tom une fois (pas lu) ;
- 2 programmes (Léa et Tom), déjà envoyés (version 1), et leurs réalisations sur les **6 dernières semaines** ;
- 3 séances passées par patient (avec exercices, notes et points à reprendre), des bilans, consentements, messages et entrées du journal d'accès.

Tous les comptes ont des e-mails en `@exemple.test` (domaine réservé, jamais réel) et le mot de passe défini par `SEED_PASSWORD` dans `.env`. Le seed refuse de tourner si `NODE_ENV=production`.

## Commandes

| Commande                       | Effet                                                                                                                                                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm db:up`                   | Démarre PostgreSQL (Docker).                                                                                                                                                                                         |
| `pnpm db:migrate`              | Applique les migrations (crée les tables).                                                                                                                                                                           |
| `pnpm db:seed`                 | Remplace le contenu par les données fictives.                                                                                                                                                                        |
| `pnpm db:reset`                | Efface **toute** la base de développement puis réapplique les migrations.                                                                                                                                            |
| `pnpm --filter @app/db studio` | Ouvre Prisma Studio (port 5555) pour regarder les données. Studio n'accepte que `localhost` : dans un Codespace, l'ouvrir via VS Code Desktop (le port public ou l'adresse `app.github.dev` donnent une erreur 403). |
| `pnpm test`                    | Lance aussi les tests de base sur une base séparée `…_test`, recréée vide à chaque fois.                                                                                                                             |
