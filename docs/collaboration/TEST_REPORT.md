# Contrôle de livraison · 15 décembre 2026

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
