# Relève

## Partiels et planning · 17 décembre 2026

La compilation locale intègre la nouvelle page Partiels et son accès au jour de l’épreuve. Les copies Auriga déjà présentes sont lues à l’ouverture. Aucun nouvel import n’est nécessaire si elles contiennent les dates et les horaires. La table d’origine reste disponible dans Imports. Les fiches Auriga conservent les révisions personnelles dans `examPlans`. Préserver la distinction entre la liste stockée `data.lessons` et les créneaux calculés par `scheduled` en modifiant les imports ou le calendrier.

Pour reproduire les contrôles, exécuter `npm test -- tests/aurigaExams.test.ts tests/examSchedule.test.ts`, puis `npm run e2e -- tests/exams.spec.ts tests/calendar.spec.ts tests/portals.spec.ts` avec le serveur local sur le port 4174. Utiliser uniquement des fixtures synthétiques. Si une ancienne version est encore ouverte, fermer toutes les fenêtres de Companion puis relancer l’application. Les changements locaux ne sont pas publiés.

Repartir du dernier commit sur main et vérifier les changements non suivis. Lire [les instructions de contribution](../../CONTRIBUTING.md). Les tests les plus importants sont dans tests/grades.spec.ts, tests/calendar.spec.ts, tests/home.spec.ts et tests/life.spec.ts. Les tests Python couvrent le serveur et les protections du lanceur.

Pour vérifier une livraison, installer dans une copie propre, compiler, lancer le serveur puis exécuter Playwright. Comparer les captures de scripts/screens.mjs après les modifications CSS. Garder les anciennes données du navigateur. Les captures doivent venir du contexte éphémère de démonstration.

Vérifier la CI du SHA courant sur GitHub. Les éventuelles limites sont recensées dans [KNOWN_BUGS](KNOWN_BUGS.md).

Fermer le serveur précédent (Ctrl+C) et les onglets Companion puis ouvrir Lancer.cmd. Confirmer uniquement des comptes gratuits, saisir Account ID et jeton Workers AI, puis clé Groq facultative. Tester Révisions en ligne avec une question non personnelle.

Lancer.cmd recharge les clés conservées sous Windows. Configurer_IA.cmd les modifie sans redémarrage immédiat. Pour une nouvelle version du serveur, fermer les onglets Companion puis redémarrer le lanceur. Vérifier Imports → Edusign. Aucun export réel ne doit servir de fixture.

## Portails scolaires · 15 décembre 2026

Imports → Activer Moodle après Configurer_Moodle.cmd. Auriga attend un tableau avec en-têtes par rubrique. Vérifier les en-têtes réels des absences et partiels après reconnexion.

Auriga · Formats absences et partiels PAR vérifiés. Pagination locale par dix. Tests Playwright sur données fictives aux largeurs 320, 390 et 1440 réussis. Import manuel du tableau complet requis pour chaque mise à jour.

## Extension Auriga

Installer AurigaChrome dans le profil Chrome personnel puis recharger Imports et activer Auriga. Garder le dossier en place. Vérifier la première lecture réelle et la reprise après redémarrage.

Actualiser AurigaChrome dans Chrome puis recharger Imports. Vérifier la version 1.0.1 sans ouvrir les onglets temporaires.

Version 1.0.1 active et lecture de fond validée. Privilégier un seul onglet Companion pour éviter les écritures concurrentes.

## Bulletin et révisions

Notes et simulateur S1 · associer les notes Auriga et valider les coefficients sur 20. Assistant en ligne · importer les PDF texte de Moodle. Bibliothèque locale séparée des sauvegardes.

## Coefficients et bulletin

S1 · les notes reconnues sont mises à jour après association initiale. Vérifier les matières inconnues dans le formulaire.

## Reprise locale · 15 décembre 2026

Le dossier Windows contient des changements non publiés (portails, extension Auriga, bulletin et tutorat). Ne pas les remplacer par le contenu de `origin/main`. Le correctif des dates a deux preuves reproductibles : `npm test -- tests/coefficients.test.ts` pour la mise à jour des notes liées, et `npm run e2e -- tests/fdp.spec.ts` sur le serveur local habituel (port 4174) pour le bulletin à 320, 390 et 1440 px. Utiliser uniquement des données fictives et un profil isolé.

Prochaine priorité : préparer une version locale stable en vérifiant la reprise des imports après fermeture puis réouverture de Chrome ; ensuite, vérifier l’installation et la sauvegarde sur un iPhone réel. Avant toute publication, examiner séparément les changements locaux existants et demander l’accord du propriétaire.
