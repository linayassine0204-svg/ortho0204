# Préparation de séance

Écran `/patients/[id]/preparation` : préparer la **prochaine** séance en quelques minutes. Il ne sert
qu'à cela : le programme à la maison se compose dans **Programme**, et l'historique des séances
passées est dans la **Fiche** (zone « Séances »).
Réservé à l'orthophoniste du cabinet (les familles n'y ont jamais accès).

## L'écran, dans l'ordre où l'on prépare

1. **Depuis la dernière séance** (bandeau compact) :
   - **à la maison** : « 4 exercices faits sur 5 prévus (80 %) », puis un tableau, un exercice du
     programme par ligne : niveau, **fait combien de fois sur combien** (pastilles), ressenti, score
     moyen et dernier score ;
   - **dernière séance au cabinet** : exercices faits, points à reprendre ; les notes complètes ne
     s'ouvrent que sur « Lire les notes ». Lien « Voir les séances » vers la Fiche.

- **Historique de chaque exercice** (suggestions et plan) : « déjà fait N× » (séances + maison) ou
  « Jamais fait » ; au survol ou au clavier, une bulle donne le détail (séances et dernière date,
  maison et dernière date, niveau actuel et depuis quand, score moyen et dernier score, ressentis).
  Règle pure `historiqueExercices` (`packages/shared`), données réunies par `historiquePatient`.

2. **Plan de la séance** : une seule liste numérotée, dans l'ordre de la séance (niveau, durée,
   consigne, ↑ ↓ pour réordonner, ✕ pour retirer), avec le nombre d'exercices et la durée totale.
   - **+ Ajouter depuis la bibliothèque** ouvre la bibliothèque dans un **panneau latéral** : le
     composant `<BibliothequeSelecteur>` réutilisé tel quel (mode sélection, filtres pré-réglés sur le
     patient, liste complète et aperçu côte à côte), avec un seul bouton « Ajouter au plan ». Son
     en-tête (titre et croix ✕ pour fermer) reste visible quand on fait défiler.
   - **Cliquer sur le nom d'un exercice** (plan ou suggestion) ouvre sa **fenêtre de détail** :
     à quoi il sert, consigne, maquette fictive de l'écran de la famille, matériel, durée, âge, et
     les consignes des 3 niveaux ; on peut y choisir le niveau et l'ajouter au plan. C'est le même
     aperçu (`<ApercuExercice>`) que dans la bibliothèque.
   - **Suggestions** en tête, avant la liste du plan (règles simples, voir plus bas) : chaque ligne donne la raison,
     un niveau modifiable, « Ajouter au plan » ou « Écarter » ; « Tout ajouter », « Proposer d'autres
     suggestions ».
3. **À préparer** (colonne de droite) : le matériel du plan, à cocher ; **matériel en plus** ajouté un
   par un (Entrée ou « Ajouter », ✕ pour retirer), enregistré aussitôt (une ligne par objet dans
   `Seance.materiel`), repris dans la fiche PDF et la Fiche.
4. **Barre du bas, toujours visible** : date, nombre d'exercices et durée, **Exporter la fiche (PDF)** et
   **Terminer la séance** : une fenêtre propose de **prendre le prochain rendez-vous** (dans 1
   semaine, 2 semaines, 1 mois ou autre date, à l'heure habituelle du patient ; ou « Pas encore
   fixée ») — ou le rappelle s'il est déjà pris —, puis la séance est enregistrée dans la Fiche.
   `POST …/terminer` accepte `{ rendezVous }` (facultatif) ; s'il est refusé (créneau pris…), la
   séance n'est pas terminée. Voir `docs/AGENDA.md`.
5. **Notes de la séance** (repliables) : objectifs, notes, points à reprendre, au clavier ou en dictée
   locale.

Le programme à la maison se compose dans **Programme** ; l'historique est dans la **Fiche**.

## Séances passées (Fiche) et « Réutiliser cette séance »

Dans la Fiche (`/patients/[id]/fiche#seances`), les séances terminées, de la plus récente à la plus
ancienne : date, exercices faits, notes. Un clic ouvre la séance en lecture (objectifs, exercices et
consignes, notes, points à reprendre, matériel, **export PDF**).

**Réutiliser cette séance** pré-remplit la préparation de la prochaine séance, puis ouvre
Préparation :

- les exercices de la séance passée, aux mêmes niveaux (retenus, origine « Copié »), ses objectifs et
  son matériel en plus ;
- sans préparation en cours, elle est créée **sans propositions** ;
- avec une préparation en cours, ses propositions en attente sont remplacées ; les exercices déjà
  retenus et les notes sont **gardés** (rien n'est perdu). La séance passée n'est pas modifiée.

## Séance proposée : les règles (pas d'IA)

Fonction pure `proposerSeance` (`packages/shared/src/seance.ts`), testée seule :

1. Seulement des exercices **de la pathologie du patient** (l'une de ses pathologies) **et de son âge**.
2. D'abord ceux **déjà travaillés** (dernière séance, puis programme à la maison) :
   - **niveau suivant** si les derniers résultats sont bons (sans dépasser 3) ;
   - **niveau en cours** sinon.
3. Puis des **exercices nouveaux**, au niveau 1, en alternant les pathologies du patient.
4. **4 exercices** au plus ; jamais un exercice déjà dans la séance.

**Résultats « bons »** (`resultatsBons`) : les 3 dernières réalisations à la maison depuis la dernière
séance sont toutes faites, aucune n'est ressentie « difficile », et le score moyen atteint 80 %
(sans score : au moins 2 « facile »). Moins de 3 réalisations : pas « bons » (on reste au niveau).

Les propositions sont enregistrées en attente (`retenu = false`) à la première ouverture. Seuls les
exercices **retenus** comptent pour le matériel, la durée et la fiche PDF. À la fin de la séance, les
propositions jamais acceptées sont retirées.

## Résumé de la maison

Période : du jour de la dernière séance terminée (compris) à hier (aujourd'hui exclu : les exercices
du jour ne sont peut-être pas faits). Sans séance terminée : les 14 derniers jours.
Exercices prévus : nombre de jours fixés dans la période, ou « N fois par semaine » au prorata.
Le taux ne dépasse jamais 100 %.

## Matériel à préparer

Le matériel de tous les exercices retenus, sans doublon (majuscules, accents et espaces ignorés),
trié, avec les exercices qui l'utilisent. Le « matériel en plus » écrit à la main s'ajoute sur la fiche.

## Fiche de séance (PDF)

Produite **sur notre serveur** avec `pdf-lib` (aucun service externe) : patient, date, objectifs, points
à reprendre, exercices (niveau, consigne du niveau, durée, matériel, mention « à valider »), matériel
à cocher, notes et lignes pour écrire à la main, pied de page « document confidentiel ». Métadonnées
neutres ; nom de fichier `fiche-seance-AAAA-MM-JJ.pdf` (sans le nom du patient). Export journalisé
(`EXPORT`, section `preparation`).

## Dictée vocale : uniquement sur l'ordinateur

La reconnaissance vocale de certains navigateurs (Chrome par défaut) **envoie l'audio à un service
externe** : c'est interdit pour des notes de séance. Le micro (\*) n'apparaît donc que si le
navigateur propose la reconnaissance **locale** (`processLocally` de l'API Web Speech) ; au clic, il
vérifie que le français est disponible sur l'ordinateur (`SpeechRecognition.available`), sinon propose
de l'installer (téléchargement du modèle, aucun audio envoyé) ou affiche « Dictée indisponible ».
Aujourd'hui, cela concerne surtout les versions récentes de Chrome ; ailleurs, saisie au clavier.
Code : `apps/web/lib/client/dictee.ts`.

**Où il y a un micro** : sur les textes que l'on rédige, avec le même composant
`<ChampDicte>` (`apps/web/components/dictee/`) — Préparation (objectifs, notes, points à reprendre),
Bilans (chaque partie), Fiche (notes), Programme (mot pour la famille), Conseils (à faire, à éviter).
**Pas de micro** sur les champs courts (matériel, nom, téléphone, recherche) ni dans la Messagerie (un
message dicté partirait sans relecture). La note « \* La voix est reconnue sur cet ordinateur… » est
affichée une seule fois par écran (`<NoteDictee>`).

## Droits et journal

- Toutes les routes passent par `can()` : action `modifier`, section `preparation` (orthophoniste du
  cabinet). Autre cabinet, famille : **404**. Une séance d'un autre patient : **404**.
- Une séance terminée ne se modifie plus : **409 `seance_terminee`**. Exercice déjà dans la séance :
  **409 `deja_dans_seance`**.
- Ouverture de l'écran : `LECTURE` ; notes et fin de séance : `MODIFICATION` ; PDF : `EXPORT`.

## API

| Route                                                            | Rôle                                                             |
| ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| `GET /api/patients/:id/preparation`                              | séance en préparation (créée avec la proposition), résumé        |
| `POST /api/patients/:id/seances/:seanceId/elements`              | ajouter `{ exerciceId, niveau }` (panneau Bibliothèque)          |
| `PATCH /api/patients/:id/seances/:seanceId/elements/:elementId`  | `{ retenu: true }`, `{ niveau }` ou `{ exerciceId }` (remplacer) |
| `DELETE /api/patients/:id/seances/:seanceId/elements/:elementId` | retirer                                                          |
| `PUT /api/patients/:id/seances/:seanceId/ordre`                  | `{ elementIds }` : ordre du plan (tous les exercices retenus)    |
| `POST /api/patients/:id/seances/:seanceId/proposition`           | d'autres suggestions que celles affichées ; `aucuneAutre` sinon  |
| `PATCH /api/patients/:id/seances/:seanceId`                      | `notes`, `pointsAReprendre`, `objectifs`, `materiel`             |
| `POST /api/patients/:id/seances/:seanceId/terminer`              | terminer la séance                                               |
| `POST /api/patients/:id/seances/:seanceId/reutiliser`            | réutiliser cette séance passée : préparation pré-remplie         |
| `GET /api/patients/:id/seances/:seanceId/pdf`                    | fiche de séance (PDF)                                            |

## Reste à faire (hors tâche 9)

- Noter un résultat par exercice pendant la séance, pour l'utiliser dans les règles de proposition
  (aujourd'hui : seuls les résultats de la maison comptent).
- Dictée sur les navigateurs sans reconnaissance locale (Safari, Firefox) : rien tant qu'ils ne la
  garantissent pas.
