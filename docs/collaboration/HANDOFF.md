# Relève

Repartir du dernier commit sur main et vérifier les changements non suivis. Lire [les instructions de contribution](../../CONTRIBUTING.md). Les tests les plus importants sont dans tests/grades.spec.ts, tests/calendar.spec.ts, tests/home.spec.ts et tests/life.spec.ts. Les tests Python couvrent le serveur et les protections du lanceur.

Pour vérifier une livraison, installer dans une copie propre, compiler, lancer le serveur puis exécuter Playwright. Comparer les captures de scripts/screens.mjs après les modifications CSS. Garder les anciennes données du navigateur. Les captures doivent venir du contexte éphémère de démonstration.

Vérifier la CI du SHA courant sur GitHub. Les éventuelles limites sont recensées dans [KNOWN_BUGS](KNOWN_BUGS.md).
