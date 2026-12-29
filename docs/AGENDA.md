# Agenda

L'agenda est la troisième entrée du menu (`/agenda`), à côté de Patients et Bibliothèque.
Il est fait dans le logiciel : aucun agenda externe (Doctolib, Google…) ne reçoit de noms de
patients ni de dates de soins (règle de sécurité).

## Écran `/agenda`

- **La semaine** de l'orthophoniste connecté : une colonne par jour (lundi → dimanche), une ligne
  par demi-heure, de 8 h à 20 h (la grille s'élargit si un rendez-vous déborde). Aujourd'hui est
  en vert ; les jours passés sont grisés et non cliquables.
- **‹ Aujourd'hui ›** pour changer de semaine (l'adresse garde la semaine : `?semaine=AAAA-MM-JJ`).
- **Clic sur un créneau libre** : fenêtre « Nouveau rendez-vous » avec le jour et l'heure déjà
  remplis. Le **patient** se choisit en tapant son nom : les patients qui correspondent
  s'affichent dessous (clic, ou flèches + Entrée). La **durée** se tape librement (« 45 min »,
  « 1 h 30 », « 1h10 » ; fonction `lireDuree`) ou en un clic (30 min, 45 min, 1 h). Même champ
  « Durée » pour « Déplacer » (Fiche, Programme) et la fin de séance.
- **Clic sur un rendez-vous** : le déplacer (jour, heure, durée), ouvrir le dossier, préparer la
  séance, ou le supprimer (avec confirmation).
- **+ Nouveau rendez-vous** en haut à droite.

## Dans le dossier patient

- **Fiche** (Séances) et **Programme** : « Prochain rendez-vous : mardi 5 janvier à 11 h · dans 1
  semaine », avec « Déplacer » (ou « Prendre rendez-vous ») et « Voir l'agenda ».
- **Terminer la séance** (Préparation) : si aucun rendez-vous n'est pris, la fenêtre propose de le
  prendre (dans 1 semaine, 2 semaines, 1 mois, ou une autre date ; l'heure et la durée habituelles
  du patient sont proposées), ou « Pas encore fixée ». Si un rendez-vous est déjà pris, il est
  simplement rappelé.

## Règles

- **Prochaine séance** = premier rendez-vous du patient qui n'a pas encore commencé. C'est la fin
  du programme à la maison : à l'envoi, son jour est recopié dans la version
  (`VersionProgramme.jusquAu`, seulement s'il est après aujourd'hui) et la famille voit « à faire
  jusqu'au … ». Si le jour du prochain rendez-vous change, le programme est marqué « à renvoyer ».
- **Jour** : d'aujourd'hui à un an ; **heure** : le rendez-vous tient entre 7 h et 21 h ; **durée** :
  15 min à 3 h (sinon 400 `rendez_vous_invalide`). Heures de Paris (heure d'été gérée).
- **Pas de chevauchement** dans l'agenda d'un même orthophoniste (409 `creneau_pris`) ; bord à bord,
  ça passe. Deux collègues peuvent avoir le même créneau.
- **Droits** : seul l'orthophoniste du cabinet du patient prend un rendez-vous ; un rendez-vous ne
  se déplace ou ne se supprime que dans l'agenda de son orthophoniste (404 sinon, comme pour un
  autre cabinet). La famille n'a pas d'agenda (404).
- Chaque création, déplacement ou suppression est journalisé (`MODIFICATION`, section `fiche`).
  L'agenda ne contient aucune donnée de santé : seulement des créneaux et des noms.
- Si le rendez-vous demandé à la fin de séance est refusé, la séance n'est pas terminée
  (transaction).

## API

| Route                         | Rôle                                                           |
| ----------------------------- | -------------------------------------------------------------- |
| `GET /api/agenda?semaine=…`   | la semaine (un jour quelconque), ses rendez-vous, les patients |
| `POST /api/rendez-vous`       | `{ patientId, date, heure, dureeMinutes }`                     |
| `PATCH /api/rendez-vous/:id`  | `{ date, heure, dureeMinutes }`                                |
| `DELETE /api/rendez-vous/:id` | supprimer                                                      |
| `POST …/seances/:id/terminer` | `{ rendezVous?: { date, heure, dureeMinutes } }`               |

Les réponses de `POST`, `PATCH` et `DELETE` renvoient aussi `prochainRendezVous` du patient.
Règles pures (créneau, heure de Paris, chevauchement, semaine) : `packages/shared/src/rendez-vous.ts`.
