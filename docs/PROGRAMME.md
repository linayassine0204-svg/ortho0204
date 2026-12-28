# Programme à la maison

C'est le **seul endroit** où l'on ajoute des exercices pour la maison (la Préparation ne prépare que
la séance au cabinet).

## Écran `/patients/[id]/programme`

Même modèle que la Préparation (mêmes composants, dans `components/exercices/`), en **3 étapes
numérotées** : 1. Choisir les exercices, 2. Vérifier la semaine, 3. Partager avec la famille.

- **Titres de colonnes** au-dessus de la liste : Exercice, Niveau, Jours.
- **Le mot pour la famille est visible sous le nom** (ou un lien « Ajouter un mot pour la famille ») ;
  un clic ouvre la zone d'écriture sous la ligne (Enregistrer / Annuler).
- **Étape 2, la semaine** : lundi → dimanche, ce que la famille verra chaque jour (fonction
  `planSemaine`, recalculée à chaque changement) ; « Repos » les jours sans exercice ; les exercices
  sans jour fixe sont listés à part (« quand vous voulez dans la semaine »).

- **Une liste compacte**, une ligne par exercice, colonnes alignées : numéro, icône, nom (et le mot
  pour la famille, ou sinon la consigne), **niveau** (liste « Niv. 1 / 2 / 3 »), **jours**, puis ↑ ↓ ✕ discrets.
- **Les jours sont dans la ligne** : 7 pastilles (Lu Ma Me Je Ve Sa Di), un clic coche ou décoche
  le jour (enregistré tout de suite). Sans jour coché, une petite liste juste en dessous donne le
  nombre de fois par semaine, « au choix » de la famille.
- **Suggestions**, sous la liste (règles simples, pas d'IA ; fonction pure `suggererProgramme`) :
  d'abord les exercices travaillés à la **dernière séance terminée** au cabinet, au même niveau ;
  puis des exercices **nouveaux** de la pathologie et de l'âge du patient, au niveau 1, en alternant
  ses pathologies. Jamais un exercice déjà dans le programme (un exercice retiré redevient
  suggérable). On en voit 3 à la fois : « Ajouter » (au niveau choisi), ✕ « Écarter », « Tout
  ajouter », « Proposer d'autres suggestions ». Les suggestions écartées reviennent au rechargement
  de la page (rien n'est enregistré).
- **Cliquer sur le nom** (d'un exercice du programme ou d'une suggestion) ouvre la fenêtre de détail : description, maquette fictive de l'écran de la
  famille, matériel, les 3 niveaux ; on peut y changer de niveau.
- **« + Ajouter depuis la bibliothèque »** ouvre un **panneau latéral** : c'est le composant
  `<BibliothequeSelecteur>` de la tâche 4, **réutilisé tel quel** en mode sélection (filtres
  pré-réglés sur la pathologie et l'âge du patient, bouton « Ajouter au programme »). Une croix le
  ferme.
- **Barre du bas, toujours visible** : l'état de l'envoi (jamais envoyé, envoyé le…, modifications
  non envoyées), les personnes qui verront le programme (seulement les comptes famille qui ont donné
  leur consentement), et le bouton **Envoyer à la famille** (« ✓ À jour » quand rien n'a changé).

## Règles

- **Un programme actif par patient** (garanti par la base). Il est créé au premier ajout.
- **Rythme** : si des jours sont cochés, le nombre de fois par semaine est égal au nombre de jours.
  Sans jour coché, l'exercice est « à placer librement » N fois dans la semaine.
- **Niveaux** de 1 à 3 : impossible de monter au-delà de 3 ou de descendre sous 1 (409).
- **Retirer** un exercice ne l'efface pas de la base : il est marqué retiré, pour garder l'historique
  de ce que la famille a déjà fait.
- **Envoyer** crée une **version figée** (`VersionProgramme`, numérotée 1, 2, 3…) qui contient tout ce
  que la famille doit voir : titre, aperçu, matériel, durée, niveau, consigne du niveau, jours, mot,
  étiquette « à valider ». Le programme reste modifiable. **La famille voit la dernière version
  envoyée** ; les changements apparaissent après un nouvel envoi. Un programme vide ne s'envoie pas.
- L'envoi est journalisé (`MODIFICATION`, section `programme`).

## API pour le mobile (version envoyée)

| Route                                           | Contenu                                                                                   |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /api/patients/:id/programme/semaine?date=` | programme envoyé + plan du lundi au dimanche (exercices par jour, et ceux sans jour fixé) |
| `GET /api/patients/:id/programme/jour?date=`    | exercices du jour (aperçu, niveau, consigne) + ceux à placer dans la semaine              |

- `date` (AAAA-MM-JJ) est facultative : par défaut, c'est aujourd'hui, **heure de Paris**.
- Droits vérifiés par `can()` (section `programme`) : parent relié, patient lui-même, ou
  orthophoniste du cabinet. Un autre compte reçoit **404**. **Sans consentement : 403
  `consentement_requis`**. Chaque lecture est journalisée.
- Rien n'a encore été envoyé : `{ "programme": null }`.
- Le calcul du jour et de la semaine est dans `packages/shared/src/programme.ts` (fonctions pures,
  réutilisables par l'application mobile).

## API de composition (orthophoniste du cabinet)

| Route                                                          | Rôle                                            |
| -------------------------------------------------------------- | ----------------------------------------------- |
| `GET /api/patients/:id/programme`                              | brouillon, dernier envoi, destinataires         |
| `POST /api/patients/:id/programme/elements`                    | ajouter `{ exerciceId, niveau }`                |
| `PATCH /api/patients/:id/programme/elements/:elementId`        | niveau, `foisParSemaine`, `jours`, `motFamille` |
| `POST /api/patients/:id/programme/elements/:elementId/ajuster` | `{ sens: "monter" \| "baisser" }`               |
| `DELETE /api/patients/:id/programme/elements/:elementId`       | retirer                                         |
| `PUT /api/patients/:id/programme/ordre`                        | `{ elementIds: [...] }` (tous, dans l'ordre)    |
| `POST /api/patients/:id/programme/envoi`                       | envoyer (nouvelle version)                      |

La famille n'a jamais accès au brouillon (404).
