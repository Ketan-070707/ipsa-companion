# Décisions

**Données locales.** IndexedDB et Dexie remplacent une seconde base serveur afin de garder les opérations scolaires disponibles hors connexion. Le serveur Python standard évite un environnement virtuel. Revoir ce choix si un service de synchronisation devient nécessaire.

**Interface.** Les cadres Figma initiaux utilisent Inter, une navigation de 236 px et deux colonnes sur 1440 px. La réalisation ajoute l’illustration vectorielle, les courbes et les actions. Sur mobile les commandes compactes passent dans l’en-tête et le bas d’écran. [Référence initiale](../figma.png) et [réalisation](../dashboard.png).

**Réutilisation.** Les trois dépôts de départ ont été inspectés en lecture seule. La hiérarchie des moyennes et les valeurs numériques facultatives du profil étudiant sont documentées dans [grades.md](../grades.md). Le nouveau code est indépendant. Aucun script de portail, binaire ou secret des autres projets n’est importé.

**Intégrations.** Les exports autorisés remplacent la connexion directe tant que le contrat étudiant reste inconnu. Revoir avec un schéma approuvé. Le pont local utilise des permissions temporaires. Aucun fournisseur facturé ni télémétrie.

Lancer.cmd active le tutorat à la demande sur le même port 4174. Identifiants en mémoire du serveur uniquement. GPT-OSS 120B via Cloudflare puis Groq si configuré, sans dossier scolaire joint. La facturation dépend des comptes. Le démarrage habituel reste local.

Edusign utilise un endpoint fixe HTTPS sans redirection et une route POST locale de même origine. Réutiliser la fusion ICS par identifiant, conserver les entrées absentes et bloquer les calendriers sans correspondance. Les secrets DPAPI du profil ne font pas partie du projet. Les clés IA facultatives persistent désormais entre versions, avec remplacement atomique et sans clé en clair dans le navigateur.

## Portails scolaires · 15 décembre 2026

Calendrier Moodle protégé par DPAPI, actualisé par UID toutes les 15 minutes en premier plan. Pas de suppression automatique. Auriga en lecture seule par copie locale dans le profil, incluse dans les sauvegardes. Aucun coefficient déduit du maximum de classe.

Auriga · Formats absences et partiels PAR vérifiés. Pagination locale par dix. Tests Playwright sur données fictives aux largeurs 320, 390 et 1440 réussis. Import manuel du tableau complet requis pour chaque mise à jour.

## Extension Auriga

Extension MV3 locale facultative. Alarme de 15 minutes et démarrage Chrome. Lecture seule des tableaux rendus dans des onglets temporaires, sans identifiants. Le dernier lot reste dans storage.session et Companion le reprend au premier plan. Les relevés réduits ou incompatibles exigent une vérification manuelle.

Augmenter la hauteur du tableau uniquement dans les onglets de collecte pour éviter de dépendre du défilement en arrière-plan.

## Bulletin et révisions

Fiche AERO2 FR 2026–2027 page 1. Poids ECUE et ECTS vérifiés pour cinq UE. Durées distinctes des coefficients. Moyenne ECTS indicative. Recherche lexicale locale dans les pages importées. Un passage avec accord par question, aucun identifiant scolaire.

## Coefficients et bulletin

Coefficients fournis par utilisateur · partiel 3, DS et devoir sur table 2, TP et CC 1. Renormalisation sur les matières notées. Nouvelles notes automatiques limitées à août 2026–janvier 2027, fenêtre estimée du S1.

## Dates des notes Auriga

L’association manuelle et la mise à jour des notes liées vérifient la date du calendrier avant d’écrire dans le bulletin. Un 31 novembre est refusé ; un horaire après la date reste accepté. L’import de la copie brute ne change pas. La fenêtre S1 existante reste inchangée pour l’ajout automatique.

## Partiels dans le planning · 17 décembre 2026

Les horaires proviennent de la saisie, du calendrier ICS ou de la copie locale du tableau Auriga. Quand la colonne de type d’activité est présente, seul le code `PAR` désigne une épreuve. L’application exige une matière, une date complète et une heure de début avec fin explicite ou durée. Les heures sont locales. Une fin explicite prime sur la durée. Les informations incomplètes ou contradictoires sont signalées et ne produisent aucun créneau fictif.

Le planning regroupe les salles d’une même épreuve et rapproche les examens locaux et Auriga de même matière, horaire et état d’annulation lorsque groupe et campus sont compatibles. Le calendrier exporté en ICS inclut les épreuves reconnues. Les sauvegardes JSON conservent la copie brute et les préparations séparément pour éviter de figer les horaires importés.

Les préparations sont rattachées à l’identifiant fourni par Auriga. En son absence, le rapprochement repose sur la matière, le début, le groupe et le campus. Un changement de salle conserve alors les révisions. Si l’heure de début change sans identifiant stable, la nouvelle épreuve est traitée séparément. Aucun coefficient scolaire n’est déduit d’une durée ou d’une ligne de calendrier.
