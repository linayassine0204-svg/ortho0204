# Programme à la maison

C'est le **seul endroit** où l'on ajoute des exercices pour la maison (la Préparation ne prépare que
la séance au cabinet).

## Écran `/patients/[id]/programme`

Le programme est une **semaine type**, répétée **jusqu'à la prochaine séance** : ça marche que les
séances soient chaque semaine, toutes les 2 semaines ou chaque mois.

- **Prochaine séance**, en haut : le prochain rendez-vous de l'agenda (« À faire jusqu'à la
  prochaine séance, le mardi 5 janvier à 11 h · dans 1 semaine »), avec « Déplacer » / « Prendre
  rendez-vous » et « Voir l'agenda ». Sans rendez-vous, le programme continue jusqu'au prochain
  envoi. Voir `docs/AGENDA.md`.
- **Le tableau de la semaine type** : une ligne par exercice, une colonne par jour.
  - Exercice : le nom seul (clic → fenêtre de détail). Pas de mot pour la famille à l'écran (le
    champ `motFamille` reste dans l'API, inutilisé par le logiciel).
  - **Niveau** : 1 · 2 · 3 en un clic.
  - **Lun → Dim** : une case par jour, un clic coche ou décoche (enregistré tout de suite).
  - **/ sem.** : nombre de jours cochés ; sans jour coché, une petite liste (1 à 7, « au choix » de
    la famille) et l'exercice est rappelé sous le tableau (« Quand vous voulez dans la semaine »).
  - ↑ ↓ ✕ discrets ; en pied de tableau, le nombre d'exercices par jour.
- **Historique** : sous chaque exercice (suggestions et tableau), « déjà fait N× » ou « Jamais
  fait », avec la même bulle de détail que dans la Préparation.
- **Suggestions**, sous « Semaine type » et la date de la prochaine séance, avant le titre « Exercices de la semaine » (tableau des jours) (règles simples, pas d'IA ; fonction pure `suggererProgramme`) :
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
- **Étape 2, le récap** : la semaine telle que la famille la verra, lundi → dimanche (fonction
  `planSemaine`), et les exercices « quand vous voulez dans la semaine ».
- **Barre du bas (étape 3), toujours visible** : l'état de l'envoi (jamais envoyé, envoyé le…, modifications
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
- **Prochaine séance** = prochain rendez-vous de l'agenda (voir `docs/AGENDA.md`). À l'envoi, son
  jour est **recopié dans la version** (`VersionProgramme.jusquAu`) s'il est après aujourd'hui : la
  famille voit « à faire jusqu'au … » ; si ce jour change après l'envoi, le programme est « à
  renvoyer ». Une fois la date passée, l'application dit que la suite arrive et le programme
  continue.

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
