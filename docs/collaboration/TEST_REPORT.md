# Contrôle de livraison · 15 décembre 2026

## Partiels et planning · 17 décembre 2026

La nouvelle compilation locale a réussi les 63 tests Vitest, les 12 tests Python et les 35 parcours Playwright. Vérification du serveur déjà actif sur le port 4174 et de la correspondance avec le fichier construit. Installation de contrôle des dépendances dans une copie isolée des manifestes. Le build TypeScript et Vite aboutit avec les avertissements de directive de Lucide.

Les contrôles sur données fictives couvrent la lecture des dates françaises et ISO, les salles multiples, les refus de lignes ambiguës, les doublons ICS, les annulations et la restauration JSON. Les parcours Chrome à 320, 390 et 1440 px couvrent le relevé Auriga, la recherche, la liste et l’historique, les révisions, un changement de salle, les quatre vues du planning, le raccourci de la semaine et l’export ICS. Les captures ont été contrôlées en clair et en sombre. Chrome DevTools n’a signalé aucune exception dans ces parcours.

Un contrôle séparé avec le cache activé a retrouvé un partiel, sa salle et sa préparation à 100 % dans un nouvel onglet hors ligne après fermeture du premier. Ces vérifications utilisent des profils Chrome isolés, sans connexion à un compte scolaire ni test sur téléphone physique.

## Livraison précédente

Windows, Node.js 26.15.0, npm 11.21.3, Python 3.13.17, Chrome local. Données exclusivement synthétiques. Sources du commit 28572bd extraites par git archive dans une copie propre, puis nouvelle installation et contrôles après correction de la persistance. Les tests navigateur ont utilisé le serveur du projet réinstallé sur le port 4174 avec le même code. Voir [commandes](../../CONTRIBUTING.md).

| Contrôle | Résultat local |
| --- | --- |
| npm ci --ignore-scripts | 102 paquets ajoutés. Audit npm sans vulnérabilité connue signalée |
| npm test | 43 tests Vitest réussis |
| python -m unittest discover -s tests | 9 tests réussis, lanceur et serveur |
| npm run build | TypeScript et Vite réussis. Deux avertissements de directive use client de Lucide dans la construction navigateur |
| npm run e2e | 21 parcours Playwright, dont la récupération après rechargement |
| Chrome DevTools Protocol | Runtime et Log activés. Contrôle visuel aux dimensions 1440 × 900, 390 × 844 et 320 × 700 |
| Installation | Installation réelle, raccourci Bureau créé et serveur joignable. Désinstallation testée dans un dossier temporaire |

Calcul manuel reproduit avec (15 × 3 + 13 × 2 + 16) / 6 = 14,50. Tests de saisie avec virgule, correction de valeur invalide, ajout, suppression, objectif impossible, simulation, règles, absences, fichiers ICS et CSV, lecture d’un PDF textuel, doublons, alertes, sauvegarde, effacement et restauration. La migration depuis la première version du magasin conserve le profil. Test hors ligne après chargement, navigation dans les notes, reconnexion. Vérification du cache sur contexte neuf et de la suppression d’une ancienne version synthétique.

Les contrôles ont révélé un éditeur de trajet inaccessible, une course au démarrage du raccourci clavier, des difficultés de lecture du calendrier compact et des refus de connexion lors de plusieurs installations simultanées du cache. Après augmentation de la file d’attente, neuf passages du scénario calendrier avec trois workers ont réussi. Un abandon de connexion Windows pendant un refus HTTP a aussi été observé une fois. Le serveur lit désormais le corps borné avant la réponse de refus. La première exécution Linux a mis en évidence trois rechargements pouvant interrompre une transaction en cours. Un état provisoire de l’onglet permet de rétablir les modifications si aucune version plus récente n’a été écrite. Une seconde exécution a confirmé les changements de données et signalé des erreurs de sécurité Chrome lors des rechargements. La demande de confirmation de fermeture est désormais réservée aux cas où l’enregistrement temporaire échoue. Un test ciblé a ensuite reproduit une violation script-src de la vérification de compilation dynamique de Zod. La validation utilise le mode jitless et le test surveille les événements securitypolicyviolation, sans modification de la politique du serveur. Une seconde écoute sur le même port est également refusée sous Windows.

**Mesures indicatives.** Un chargement local de production avec scripts/screens.mjs a donné un premier affichage à 236 ms et un premier contenu à 520 ms. Après navigation dans les modules, Performance.getMetrics indiquait 16,35 Mo de tas JavaScript utilisé. Il s’agit d’un échantillon de test automatisé, pas de la mémoire totale de Chrome ni d’une garantie de performance.

Les captures utilisent un horaire fixe pour rendre le résultat reproductible. Les tailles mobiles sont émulées. Aucun test de matériel iOS ou Android, de livraison native en arrière-plan, de serveur Ollama réel, de client Noor externe ou d’accès authentifié au portail scolaire. Le statut GitHub Actions se consulte sur le commit distant.

Tutorat en ligne · 43 tests Vitest, 10 tests Python et compilation réussis. Chrome 390 et 1440 px, 2 tests de révision et 1 de l’assistant local réussis. Fournisseurs simulés, comptes réels non testés.

Edusign et clés persistantes · Compilation réussie, 45 tests Vitest, 12 tests Python et deux tests Playwright sur calendriers fictifs (390 et 1440 px). Vérifications de la fusion, des annulations, de la pause après rechargement, des mises à jour sans doublon et de la reprise des secrets DPAPI sur le même profil. Pas de test sur téléphone physique.

Régression des identifiants Edusign variables couverte. Tests calendrier et synchronisation réussis sur Chrome.

## Portails scolaires · 15 décembre 2026

npm test 45 réussis, unittest 12 réussis, build réussi. Playwright tests/portals.spec.ts 3 réussis en Chrome aux largeurs 320, 390 et 1440 sur données fictives. Couverture Moodle et notes, hors absences et partiels.

Auriga · Formats absences et partiels PAR vérifiés. Pagination locale par dix. Tests Playwright sur données fictives aux largeurs 320, 390 et 1440 réussis. Import manuel du tableau complet requis pour chaque mise à jour.

## Extension Auriga

45 tests Vitest, 12 unittest et trois largeurs Playwright validés. node tests/auriga-extension.mjs utilise Chromium et un portail fictif local pour vérifier activation, deuxième lecture et pause. Installation personnelle, cycle de 15 minutes et redémarrage réel restent à valider.

AurigaChrome 1.0.1 · tests/auriga-extension.mjs reproduit le blocage de la version précédente sur une liste virtualisée fictive. Deux cycles avec pagination et changement de note puis pause passés aux largeurs 1440 et 390. Contrôle réel en arrière-plan à confirmer après rechargement.

AurigaChrome 1.0.1 rechargée dans Chrome. Lecture réelle en arrière-plan des trois rubriques et persistance après rechargement confirmées. Deux fenêtres visibles peuvent provoquer un conflit de révision. Contrôle du délai réel de 15 minutes et du redémarrage de Chrome non effectué.

## Bulletin et révisions

Build et 45 tests Vitest réussis. Playwright fdp.spec.ts, portals.spec.ts et grades.spec.ts · 10 réussis à 320, 390 et 1440 px. Calcul témoin 12,92. PDF synthétique et service IA simulé.

## Coefficients et bulletin

46 tests unitaires réussis et 10 parcours Chrome réussis après correction de la valeur attendue pour le deuxième DS. Contrôle du total de 100 % des cinq UE.

## Reprise locale · Dates des notes Auriga

47 tests Vitest, 12 tests Python et compilation réussis. Chrome : 7 scénarios bulletin/simulateur/tutorat fictif, puis 3 scénarios portails, réussis. Les variantes à 320, 390 et 1440 px couvrent le rejet du 31/11, la correction du tableau et le calcul attendu 12,92. Le test unitaire a reproduit la date 2026-11-31 avant correction. Tests sur une compilation isolée, sans sessions scolaires ni fournisseur d’IA réel. Pas de test sur iPhone physique, ni d’activation de cette compilation dans l’application utilisée.
