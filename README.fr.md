# IPSA Companion

Une application étudiante indépendante pour organiser ses cours, ses partiels et ses tâches, et comprendre l’impact de chaque note sur son semestre. Sans affiliation officielle avec l’IPSA.

[English](README.md) · [Installation](docs/installation.md) · [Guide étudiant](docs/guide.md) · [Vidéo réelle](docs/demo.webm) · [Tests](docs/collaboration/TEST_REPORT.md)

![Accueil sombre, données fictives](docs/dark.png)

## Premiers pas

Sur Windows, installe Node.js 24 ou 26 et Python 3.11 ou supérieur. Extrais les sources dans un dossier dédié puis double-clique sur **Installer_IPSA_Companion.bat** et **Demarrer_IPSA_Companion.bat**. La page s’ouvre sur [la boucle locale](http://127.0.0.1:4174/).

Le premier profil contient des exemples fictifs. Ouvre **Mode démo → Créer mon espace** pour repartir de zéro. Dans **Imports**, essaie le [fichier de notes fictives](examples/notes.csv). Les trois évaluations de mécanique donnent une moyenne de **14,50/20**. Dans **Simulateur**, ajoute une note hypothétique et observe séparément la matière, l’UE et le semestre.

## Au quotidien

Le tableau de bord personnalisable rassemble les cours, les tâches, les objectifs, les dernières notes et les alertes. Tu peux importer un calendrier ICS, comparer deux versions, préparer les examens, sauvegarder des justificatifs, suivre tes révisions et configurer des durées de transport. Les données restent dans ce navigateur. Pense à exporter régulièrement une copie privée.

| Ordinateur | Mobile émulé |
| --- | --- |
| ![Agenda fictif](docs/planning.png) | <img src="docs/mobile.png" alt="Accueil sur petit écran" width="270"> |

## Points à connaître

Les données de démonstration sont fictives. Les seuils de validation se règlent manuellement. Le profil de coefficients Aéro 2 S1 est une référence étudiante facultative, à vérifier. Seule l’école décide de la validation. Le [guide d’import](docs/imports.md) décrit les formats et les limites des PDF.

Il n’y a pas de connexion directe à Auriga, de synchronisation automatique entre appareils, de trafic en temps réel ni de fournisseur IA payant. Les rappels dépendent de l’application ouverte. Pour installer la version mobile sur iPhone, il faut une origine HTTPS dédiée. La validation mobile a eu lieu dans Chrome en émulation.

[Calculs et règlement](docs/grades.md) · [Architecture](docs/architecture.md) · [Noor](docs/noor.md) · [Sécurité](SECURITY.md) · [Feuille de route](ROADMAP.md)

La licence MIT est proposée pour les contributions originales. Son adoption reste à confirmer par le propriétaire.
