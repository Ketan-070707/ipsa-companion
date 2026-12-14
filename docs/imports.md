# Planning, partiels et imports locaux

## Périmètre vérifié

[Auriga présente des API REST pour les échanges entre systèmes d’établissement](https://www.auriga.fr/erp-scolarite/). [La FAQ publique de l’IPSA oriente les étudiants vers Pegasus pour le planning](https://www.ipsa.fr/admissions/preparer-sa-rentree/). Ces informations ne précisent ni autorisation d’accès étudiant par une application tierce ni contrat d’API pour ce campus.

Companion traite uniquement les fichiers que tu fournis. Aucune connexion au portail ni synchronisation en arrière-plan avec l’école n’est effectuée. Utilise seulement les moyens d’export que ton établissement t’autorise à utiliser. Le format Companion v1 ci-dessous vient de ce projet. Une compatibilité avec tous les relevés Auriga ou Pegasus reste à vérifier sur un schéma anonymisé et autorisé.

## Premier essai

1. Dans **Imports**, choisis [le calendrier fictif](../examples/planning.ics), puis vérifie la date, l’heure et la salle de chaque cours dans l’aperçu.
2. Confirme. Dans **Emploi du temps**, cherche « mécanique » pour afficher aussi les dates passées. Les exemples sont datés de décembre 2026.
3. Réimporte le fichier identique. Les deux événements doivent être signalés comme doublons. Modifie ensuite la salle B12 dans une copie, en conservant le même UID. Un seul changement doit apparaître.
4. Essaie [les notes fictives](../examples/notes.csv) et [les absences fictives](../examples/absences.csv). Dans un espace vide, les trois notes donnent 14,50 sur 20 pour la matière. La note de 6,5 sur 10 devient 13 sur 20.
5. Pour tes propres données, crée un profil hors démo et sauvegarde-le dans **Paramètres** avant un import important. Les historiques, sauvegardes et calendriers exportés peuvent contenir des données personnelles. Garde-les hors du dépôt.

## Comparaison des versions

Chaque ligne rejetée indique son numéro et le motif. Pour un calendrier, ce numéro correspond à l’ordre des événements. Pour un CSV, c’est le numéro d’enregistrement en comptant l’en-tête. Les doublons identiques sont ignorés. Deux valeurs contradictoires pour le même identifiant dans un fichier provoquent le rejet des lignes concernées. Les modifications de lignes déjà enregistrées et les imports partiels demandent une validation supplémentaire. En l’absence de ligne valide, rien n'est modifié.

Les données sont regroupées par identifiant stable dans chaque catégorie, indépendamment du nom du fichier. Utilise un préfixe pour distinguer deux sources. Changer les identifiants crée de nouvelles lignes. Les séances saisies manuellement et les séances issues d’une autre source avec des identifiants différents peuvent donc se superposer. L’historique conserve les 100 derniers imports confirmés et modifications manuelles du planning. Seuls les champs de planning sont comparés, les changements de préparation personnelle restent hors de ce journal.

Fichiers limités à 5 Mio et 3 000 enregistrements par import. Le calendrier et le CSV sont lus dans un processus de travail du navigateur, annulable après sélection du fichier et arrêté au bout de 15 secondes. Avec de gros fichiers, exporte une période plus courte.

## Planning iCalendar

Le modèle accepte des événements VEVENT avec UID, SUMMARY, DTSTART et DTEND ou DURATION. Les créneaux doivent avoir des horaires définis dans une même journée. Les dates sans heure, les valeurs invalides et les séries de plus de 512 occurrences sont rejetées. Les récurrences bornées sont développées en créneaux individuels. L’identifiant d’une occurrence comprend son horaire d’origine. Conserver le même UID et le RECURRENCE-ID d’origine pour déplacer une occurrence. Si toute la règle de récurrence change, vérifier les anciens créneaux manuellement.

Les heures UTC et les fuseaux identifiables sont convertis dans le fuseau du navigateur à l’import, avec précision à la minute. Les heures flottantes sont lues en heure locale. Vérifie le fuseau de l’appareil avant import ou export, notamment lors d’un voyage. Les heures locales restent enregistrées telles quelles. Une salle est lue depuis LOCATION. À défaut d’un type Companion, les mentions CM, TD, TP, khôlle, examen, exam ou partiel dans le titre aident à classer un créneau. Vérifie et complète les champs de l’événement avec un clic.

Une annulation explicite par STATUS:CANCELLED ou METHOD:CANCEL est prise en compte pour un UID correspondant. Une omission, un changement de période ou une nouvelle exclusion EXDATE ne supprime pas un cours déjà importé. Le calendrier reste utilisable avec les données précédentes en cas de problème. La durée affichée par le planning exclut les annulations et compte une seule fois les chevauchements. Les intervalles libres sont mesurés entre deux cours le même jour.

Le bouton **ICS** exporte tous les créneaux, y compris les annulations, au format UTC. Les noms d’enseignants, groupes, campus et types de cours sont inclus comme propriétés Companion. Les rappels, liens et objectifs personnels ne sont pas inclus. Google Agenda, Apple Calendrier et Outlook peuvent servir de destination au fichier via leurs fonctions d’import. Cette opération est ponctuelle. Le comportement des services externes lors d’un deuxième import reste à vérifier chez chacun.

## CSV Companion v1

Choisis un modèle dans **Imports**. Depuis Excel, utilise CSV UTF-8. Les séparateurs pris en charge sont le point-virgule, la virgule et la tabulation. Entoure de guillemets les cellules contenant le séparateur. Les nombres acceptent une virgule ou un point. Dates au format AAAA-MM-JJ ou JJ/MM/AAAA. Les libellés, identifiants et noms de matière sont limités à 160 caractères.

| Colonne | Contenu des notes |
| --- | --- |
| id | Identifiant stable de l’évaluation |
| matiere | Nom exact utilisé dans Notes |
| semestre | Par exemple S1 |
| ue | Nom exact de l’unité |
| date | Date de l’évaluation |
| type | DS, TP, partiel ou autre libellé |
| note | Points obtenus, de zéro au barème inclus |
| bareme | Maximum strictement positif, 20 si absent |
| coefficient | Poids strictement positif de l’épreuve |
| poids_matiere | Poids positif de la matière au sein de l’UE, à fournir avec ects |
| ects | Poids positif de l’UE pour le calcul, identique pour ses matières |

Les deux dernières colonnes peuvent rester vides. Les pondérations déjà configurées sont conservées. Pour une nouvelle matière, vérifie les pondérations provisoires dans **Notes & moyennes**. Toute valeur incompatible avec une UE ou une matière déjà configurée est signalée. Une absence dans la colonne note est rejetée et doit être classée séparément.

Pour les absences, utilise les colonnes id, matiere, date, minutes et statut. La durée est un entier de 1 à 1 440 minutes. Les statuts sont Justifiée, Non justifiée ou Retard. Une mise à jour conserve les justificatifs et rappels locaux.

## PDF textuel

Choisis un PDF non protégé de 30 pages maximum, avec du texte sélectionnable. Vérifie le texte extrait et les suggestions. Une table contenant l’en-tête du CSV peut être reprise directement. Une ligne comme « 12/12/2026 Mécanique TP 8,5/10 coeff. 3 » préremplit des champs dans le tableau éditable. Complète notamment l’identifiant, le semestre et l’UE. Une présentation complexe peut nécessiter une transcription depuis la zone de texte. Seules les lignes du tableau vérifiées puis confirmées sont intégrées. Le texte du PDF n’est pas enregistré dans la base par le module d’import. Aucun OCR ni service d’IA n’est utilisé.

## Préparer un partiel

Ajoute un partiel ou choisis le type Examen sur un créneau existant. Saisis un coefficient pour information, un niveau de préparation, un chapitre par ligne, une échéance de révision et éventuellement un lien HTTPS. Le niveau de préparation est une estimation personnelle indépendante des cases cochées. Chaque date de révision renseignée apparaît dans le planning de préparation. Les partiels passés ou annulés sont consultables dans **Historique**. Le coefficient d’examen n’ajoute aucune note.
