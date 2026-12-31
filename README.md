# TuL’asOuPas — quiz, blind test et bingo musical entre amis

- **Régie** (ordinateur de l'animateur) : réglages, lancement, bonne réponse à annoncer, saison.
- **Écran TV** : fenêtre séparée à glisser sur le vidéoprojecteur (plein écran d'un clic).
- **Téléphones** : les joueurs scannent le QR code, choisissent nom, avatar, couleur et acceptent les conditions.
- **Télécommande** (optionnelle) : la régie sur téléphone ou tablette, pour animer au micro.
- **Saison** : classement annuel avec points, bonus et malus ; chaque joueur suit ses points.

## Fichiers (tous dans le même dossier sur GitHub)
| Fichier | Rôle |
| --- | --- |
| `index.html` | Le jeu (régie, écran TV, joueurs, télécommande, éditeur, saison) |
| `config.js` | Réglages réseau, facultatifs |
| `.github/workflows/reveil-supabase.yml` | Tâche GitHub quotidienne qui empêche la base Supabase de se mettre en pause |
| `supabase-saison.sql` | À coller une seule fois dans Supabase (SQL Editor) pour le classement de saison en ligne |
| `conditions.html` | Règles du jeu et vie privée |
| `test.html` | Test de connexion de l'appareil |
| `simulateur.html` | Téléphones virtuels (démo hors ligne ou vraie partie) |
| `banque.js` | **Indispensable** : la banque de questions, chargée par l'écran et l'éditeur, pas par les joueurs |
| `sw.js` | Copie locale du site, pour redémarrer sans internet |
| `reseau.js`, `peerjs.min.js` | Connexion des téléphones : directe, puis relais chiffré (licence PeerJS : MIT) |
| `mock-reseau.js` | Réseau simulé utilisé par la démo |
| `modele-questions.csv` | Modèle Excel pour importer des questions |
| `logo.png`, `qrcode.min.js`, `qrcode-LICENSE.txt` | Logo et générateur de QR code |

Le dossier `data/` est créé automatiquement dans le dépôt par la sauvegarde en ligne (quiz chiffrés, saison) : ne pas le supprimer.

## Mise en ligne
1. github.com → **New repository** `tulasoupas` (Public).
2. **Add file → Upload files** → déposer tous les fichiers → **Commit changes**.
3. **Settings → Pages** → Branch `main` / `(root)` → **Save**. Adresse : `https://n3wtonson.github.io/tulasoupas/`.
5. Sauvegarde en ligne (une fois par appareil admin) : Mes quiz → **Connecter** → suivre les 4 étapes (jeton GitHub « Contents : Read and write » limité au dépôt).

## Pendant la soirée
- Ordinateur : **Lancer la partie** → la régie s'affiche et l'écran TV s'ouvre dans une autre fenêtre.
  Glisser cette fenêtre sur le vidéoprojecteur (ou elle s'y place seule si le navigateur le permet), cliquer dedans → plein écran.
- Tablette seule branchée à la TV : **Mode écran unique**, et piloter avec la télécommande.
- Espace / Entrée dans la régie : étape suivante.

## Saison
Barème par défaut (modifiable dans la régie → Saison → Barème) :
place 25/18/15/12/10/8/6/4/2/1 · participation +5 · sans faute (≥ 5 questions) +10 · série de 5 bonnes réponses +5 · abandon −5.
Bonus / malus manuels avec motif, classement complet, « Afficher à l'écran », nouvelle saison (l'ancienne est archivée).
Chaque joueur a un **code joueur** (page « Classement de la saison ») pour retrouver ses points sur un autre téléphone.

## Questions
- **2 367 questions intégrées** : 10 catégories × 200 (chacune en 6 sous-catégories, ex. Cinéma & TV › Disney & Pixar)
  + **Soirées décennies** : Années 70, 80, 90, 2000, 2010, 2020 (60 questions chacune : Musique, Cinéma & TV, Actualité, Sport & société).
- Créer un quiz (Mes quiz) :
  - **⚡ Quiz express** : cocher des thèmes (ou un bouton « Soirée Années 80 »), choisir le nombre → créé. 🔄 remplace une question.
  - **✍️ Écrire mes questions** : question, bonne réponse, 1 à 3 mauvaises (ou Vrai / Faux), puis « Ajouter et continuer ».
  - **📥 Importer un fichier** : Excel (`modele-questions.csv`, CSV point-virgule) ou OpenQuizzDB en JSON (CC BY-SA 4.0, source affichée).
- Sans quiz perso : réglages → « Banque de questions » + choix des thèmes.

## Habillage
- Thème néon / arcade TuL’asOuPas ? (fond #0d0f17, violet #8b5cf6, cyan #06b6d4, rose #ec4899), polices Outfit, Orbitron et Bungee.
- 25 avatars illustrés originaux au choix des joueurs (aucun ne représente de l'alcool) + 10 couleurs.
- Thèmes Vins / Bières & spiritueux / Cocktails décochés par défaut : à cocher volontairement.
- Aucun lot alcoolisé (conditions v3).

## iPhone, jeton GitHub, classement
- **Plein écran iPhone / iPad** : Safari → Partager → « Sur l'écran d'accueil ». L'icône TuL’asOuPas s'ouvre sans barres (fichiers `manifest.webmanifest` + icônes).
- **Jeton GitHub** : le créer avec **Expiration : No expiration**. Sinon, saisir sa date d'expiration : l'appli prévient 30 jours avant ; un jeton expiré est signalé et rien n'est perdu.
- **Classement de la saison** : en partie, lu en direct depuis l'animateur ; hors partie, lu directement dans le dépôt GitHub (plus d'attente de GitHub Pages).

## Mode d'emploi
`guide.html` : bouton **📖 Mode d'emploi** sur l'accueil, dans la régie, la télécommande, l'éditeur et les réglages ⚙️. Check-list avant soirée, déroulé, saison, dépannage ; imprimable.

## Blind test (extraits YouTube)
Dans l'éditeur, champ **🎵 Extrait YouTube** (+ début, durée 10 ou 15 s) ; en Excel : 7e colonne = lien, 8e = début.
La TV affiche « 🎵 Écoutez… » ; l'extrait est joué par la régie (son de l'ordinateur de l'animateur ; en écran unique, par la tablette) ; le lien YouTube n'est envoyé aux téléphones qu'à la réponse. Rien n'est hébergé sur le site.

## Tester sans public
`simulateur.html` → **Démo complète** (écran TV + télécommande PIN 0000 + téléphones virtuels, sans internet)
ou **Rejoindre une vraie partie**.

## Versions
- **3.3.2** (31/12/2026) : mise à jour automatique des pages gardées en mémoire, retour de C'est pas sorcier, Les Guignols et Téléfoot (Deezer), page « Difficulté mesurée ».
- **3.3.1** (31/12/2026) : plus aucun extrait uniquement sur YouTube (18 remplacés, 2 passés sur Deezer).
- **3.3.0** (31/12/2026) : volumes des bruitages égalisés, 6 nouveaux sons, extraits en fondu, au même niveau et prolongés pendant la réponse, musique baissée sous les bruitages, tic-tac en blind test, question sur l'artiste, extraits de plus en plus longs, années 2020 plus faciles.
- **3.2.0** (31/12/2026) : boutons « Soirée simple » (par défaut) et « Soirée complète », réglages rangés en 6 groupes, bilan de fin enrichi (duelliste, votes, menteur).
- **3.1.1** (31/12/2026) : défi reçu 2 fois au plus par joueur, rendu en cas de déconnexion, impossible entre coéquipiers ; photo gardée avec le texte si l'envoi échoue.
- **3.1.0** (31/12/2026) : vote « Qui de nous… ? », défi entre deux joueurs, 130 tableaux célèbres en plus, envoi d'anecdote gardé jusqu'à la confirmation, auteurs en veille pris en compte, jokers expliqués.
- **3.0.1** (31/12/2026) : quiz du groupe annoncé sur la TV, liste des envois (voir, valider, retirer) sur l'écran et la télécommande, retrait par le joueur, photos dans la copie de secours, joker ×2 bloqué en manche finale.
- **3.0.0** (31/12/2026) : quiz sur votre groupe (anecdotes et photos envoyées par les téléphones), images dévoilées peu à peu, jokers 50/50 et points doublés, anecdotes récentes vérifiées.
- **2.9.0** (31/12/2026) : anecdotes sur 1117 questions, 28 questions ajoutées sur les années 2000 et 2010.
- **2.8.0** (31/12/2026) : moqueries et bravos sous les réponses, réponse affichée 8 s (réglable), anecdotes sur 845 questions (TV et téléphones), 185 extraits difficiles, 145 questions moyennes et difficiles (sport, cinéma, célébrités, BD, langue, pays).
- **2.7.0** (30/12/2026) : messages de bravo quand une seule personne trouve la bonne réponse (TV, téléphones, acclamations, bilan de fin) ; liste des joueurs les plus rapides avec leur temps à chaque réponse.
- **2.6.0** (30/12/2026) : secours Deezer pour les extraits qui n'existaient que sur YouTube, vidéos supprimées écartées un mois, 134 questions moyennes et difficiles (Nature, vin et cuisine, musique), questions sensibles au temps datées, rappel de mise à jour après 9 mois.
- **2.5.0** (30/12/2026) : quiz personnels sauvegardés en ligne avec le code de groupe, accueil allégé (questions chargées ensuite, musiques d'ambiance réduites), extraits en panne remplacés, 187 questions de plus pour les décennies 70 à 2010.
- **2.4.0** (30/12/2026) : trophées de saison, base Supabase gardée éveillée, 455 extraits de plus avec un secours Deezer fixe, 96 questions de plus en Nature, Défi chiffré et Télévision.
- **2.3.0** (30/12/2026) : classement de saison sauvegardé en ligne (Supabase, chiffré), bilan de fin de partie, réactions emoji sur la TV, tirage plus équilibré, 362 questions et extraits de plus.
- **2.2.0** (28/12/2026) : plus de 80 moqueries quand une seule personne se trompe, aussi sur les téléphones, désactivables.
- **2.1.0** (28/12/2026) : 1 100 questions de plus : images (drapeaux, monuments, animaux), blind tests étoffés, questions difficiles et actualité 2025-2026 ; réponses périmées corrigées.
- **2.0.1** (28/12/2026) : bingo : 20 s pour le dernier morceau, titre donné si l'extrait est en panne, nouvel essai si le réseau manque ; le format du projecteur ne reste plus actif depuis l'accueil.
- **2.0.0** (28/12/2026) : bingo musical ; textes recentrés sur le jeu entre amis.
- **1.9.0** (28/12/2026) : équipes, buzzer, estimations, manche finale ; reprise sur la télécommande ; mode sans téléphones ; page joueur 6 fois plus légère et sans les réponses ; signalement des questions ; mode confort.
- **1.8.0** (28/12/2026) : chaque extrait et chaque image sont chargés avant la partie ; ce qui ne marche pas est remplacé automatiquement.
- **1.7.0** (28/12/2026) : relais chiffré automatique quand la connexion directe est bloquée (4G/5G, Wi-Fi isolé) ; l'ancien relais public ne répondait plus.
- **1.6.0** (28/12/2026) : 97 extraits difficiles ajoutés au blind test, niveaux partagés entre appareils (data/niveaux.json), thème « Vins & alcools » séparé sur le projecteur.
- **1.5.0** (28/12/2026) : 213 questions ajoutées (surtout difficiles), niveaux recalés d'après les réponses des joueurs, niveau au choix en partie rapide.
- **1.4.0** (28/12/2026) : niveaux de difficulté (facile, moyen, difficile, progressif) sur toute la banque.
- **1.3.0** (28/12/2026) : jeu affiché sur la TV depuis un téléphone (adresse courte `?tv` + code, ou recopie d'écran guidée), alerte et reconnexion automatique si le téléphone s'endort.
- **1.2.0** (28/12/2026) : textes TV jamais coupés, classements et salle d'attente adaptés au nombre de joueurs, bouton Retour du projecteur, lots réservés aux 3 premiers avec des points, plus de doublons dans une partie. Le numéro de version est affiché en bas de l'accueil.
