# Notes, simulations et statistiques

Les moyennes restent **provisoires**. Les données saisies et importées forment ton bulletin local. Seul le jury peut prononcer la validation du semestre.

## Construire un bulletin

1. Dans **Notes & moyennes**, choisis le semestre. Le semestre actif du tableau de bord se règle dans les paramètres.
2. Sélectionne **Ajouter une note** et indique la matière, son unité d’enseignement (UE), la note sur 20, le coefficient de l’épreuve, le type et la date. La virgule et le point sont acceptés. Une note peut valoir zéro. Le coefficient doit être strictement positif. Garde les absences dans **Absences**.
3. Dans **Matières et UE**, vérifie le poids de chaque matière et les ECTS de son UE. Une nouvelle matière sans configuration reçoit un poids de 1. Une nouvelle UE sans coefficient reçoit 1 à titre provisoire. Les ECTS d’une même UE sont communs à ses matières. Les poids d’une UE sont relatifs, donc 3 et 1 produisent la même répartition que 75 et 25.
4. Si tu connais le nombre d’évaluations restantes, inscris-le et actualise-le manuellement après chaque épreuve. Un tiret indique une valeur inconnue. Le signe ≥ indique un total partiel.
5. Les filtres de matière et de type réduisent uniquement la liste d’évaluations. Le crayon ouvre la correction ou la suppression. Pour supprimer une matière, déplace ou supprime ses notes d’abord. Un changement de nom ou d’UE dans une fiche modifie les notes associées à cette matière et à ce semestre. Le planning et les tâches conservent leurs propres libellés.

Une matière est identifiée par son nom exact et son semestre. Évite les variantes orthographiques. Pour deux enseignements de même nom, ajoute un code distinct à chacun. Lorsqu’une matière est déjà configurée, sa fiche détermine son UE.

### Profil Aéro 2 S1

La section **Profil facultatif** propose les pondérations de la [maquette étudiante Aéro 2 S1 2026–2027](https://github.com/Ketan-070707/moyennes-auriga-ipsa/blob/main/moyennes-auriga-ipsa.user.js), version 1.2, objet Git `dd15c2698fa81c455660cd53ae81c2a954aece01`. Cette source secondaire requiert une vérification par rapport aux documents de ta promotion. Le moteur a été écrit indépendamment du script.

La présélection ajoute les matières manquantes du S1 sans remplacer les fiches existantes. Elle attribue les poids aux matières non configurées de même nom. Voltaire reste hors moyenne dans ce profil. Les coefficients des épreuves restent au choix de l’utilisateur. Le script étudiant suggère notamment 3 pour le partiel, 2 pour le DS et 1 pour le TP. Aucune règle de validation ne se charge automatiquement.

## Vérifier un calcul

À chaque niveau, on divise la somme des produits des valeurs et des poids par le total des poids retenus.

| Niveau | Valeurs | Poids |
| --- | --- | --- |
| Matière | Notes sur 20 | Coefficients des épreuves |
| UE | Moyennes des matières notées et incluses | Poids des matières |
| Semestre | Moyennes des UE calculables | ECTS des UE |

Avec 15 coefficient 3, 13 coefficient 2 et 16 coefficient 1, on obtient (45 + 26 + 16) ÷ 6 = **14,50**. Si cette matière pèse 3 et une autre notée 6 pèse 1, l’UE vaut exactement 12,375. Avec 6 ECTS pour cette UE et 3 pour une autre à 10, la moyenne semestrielle affichée est **11,58**. Les arrondis d’affichage ne servent jamais d’entrée au niveau suivant.

Une matière sans note et une UE sans matière notée n’entrent pas dans le dénominateur. Une note absente ou invalide ne vaut jamais zéro par défaut. La colonne **Impact semestre** compare la moyenne avec et sans l’évaluation. Retirer la dernière note d’une matière ou d’une UE change la répartition des poids. Un tiret indique qu’une des deux moyennes est impossible à calculer.

## Simuler

Le **Simulateur** utilise une copie temporaire des calculs. Les changements disparaissent quand tu quittes l’écran. Choisis une matière et un coefficient, saisis une note ou déplace le curseur. Ajoute des hypothèses pour tester plusieurs épreuves à la fois.

- Le scénario réaliste part de la moyenne de la matière, ou de ton objectif lorsqu’elle manque.
- Les scénarios pessimiste et optimiste retranchent ou ajoutent 3 points, dans les limites de 0 à 20. Ce sont des repères manuels.
- La saisie libre active le scénario personnalisé.
- Les lignes **Quelle note viser ?** repartent chacune des notes enregistrées. Chaque ligne teste une seule épreuve supplémentaire avec le coefficient choisi. La flèche remplace les hypothèses par cette épreuve.
- La note minimale est calculée en interpolant les moyennes obtenues pour 0 puis 20. Elle est arrondie au centième supérieur. Zéro signifie qu’un zéro suffirait. **Impossible** signifie qu’un 20 à cette seule épreuve ne suffirait pas.
- La liste est triée par gain sur la moyenne du semestre pour un point gagné à cette épreuve.

### Configurer une validation personnelle

Ouvre **Configurer les règles**. Tu peux conserver une copie locale du règlement PDF (2 Mo maximum) puis en saisir les critères vérifiés. Le PDF sert de référence consultable. L’application n’interprète pas automatiquement le texte réglementaire. Elle sait importer et exporter les champs structurés en JSON, séparément de la pièce jointe. [Cet exemple fictif pour S1](../examples/regles-simulation.json) montre tous les champs.

| Champ JSON | Sens |
| --- | --- |
| `semester`, `source` | Semestre sélectionné et référence ou mention « Hypothèse personnelle » |
| `subjectMin`, `unitMin`, `semesterMin` | Seuils facultatifs sur 20 pour la matière, l’UE, le semestre |
| `gradeMin` | Toute note inférieure à cette valeur empêche la validation simulée de son UE |
| `credits` | ECTS requis. Nécessite `unitMin` |
| `compensation` | `none` désactive la compensation. `unit` autorise une UE au seuil à compenser ses matières. `semester` autorise un semestre au seuil à compenser les UE et leurs matières |
| `resit` | `none` désactive les rattrapages. `best` conserve la meilleure des deux notes. `latest` remplace la première par la nouvelle |

Les champs de seuil absents désactivent ces contrôles. Les valeurs numériques JSON utilisent un point décimal. Les modes et les deux premiers champs sont obligatoires. Le rattrapage simulé porte sur une note existante et conserve son coefficient. Le plancher par note est impératif, même en cas de compensation. Une UE rapporte ses ECTS simulés si toutes ses matières incluses ont une moyenne et satisfont les critères après compensation. Le résultat reste provisoire si des épreuves restent à passer.

**Limites** — Un seul jeu de règles peut être conservé à la fois. Exporte tes critères avant un changement de semestre. Il n’y a ni bonus automatique, ni plafonnement de rattrapage, ni seuil différent selon la matière. Les statuts de matière comparent la moyenne à l’objectif personnel configuré dans le profil. Le panneau de validation applique séparément les règles aux hypothèses.

## Lire les statistiques

Le graphique cumule les notes connues à la fin de chaque journée d’évaluation avec les poids courants. Modifier un poids recalcule tout l’historique affiché. Les barres par matière ouvrent les fiches de pondération. La présence, les cours terminés, les tâches et le temps de révision saisi en minutes portent sur l’ensemble de l’espace, toutes périodes confondues.

## Reproduire les contrôles

Depuis la racine, exécuter `npm test -- tests/grades.test.ts`. Pour Chrome, démarrer l’application sur le port 4174 puis lancer `npm run e2e -- tests/grades.spec.ts`. Les tests créent des contextes isolés et utilisent des données fictives.
