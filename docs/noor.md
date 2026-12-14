# Contrat local Noor v1

La passerelle est facultative et désactivée au démarrage. Aucun changement dans Noor. Dans Paramètres sur le serveur Windows, coche les permissions nécessaires, clique sur Autoriser Noor et transmets le jeton au client local dans un canal privé. Le jeton est gardé en mémoire dans la page. Évite le presse-papiers synchronisé. Ne l’inscris ni dans un script ni dans un journal.

Le client local envoie les requêtes à `http://127.0.0.1:4174`, avec l’en-tête `Authorization: Bearer <jeton>`. Pour un POST, indique `Content-Type: application/json`. Un client natif ne renseigne pas d’Origin. Un autre site web n’obtient aucun accès CORS. Une seule session peut être active.

| Permission | Requête | Résultat JSON |
| --- | --- | --- |
| next | GET /noor/next | Cours suivant ou null |
| lessons | GET /noor/lessons | Liste triée des cours non annulés |
| exams | GET /noor/exams | Même format, examens |
| grades | GET /noor/grades | average et subjects du semestre actif, valeurs absentes à null |
| tasks | GET /noor/tasks | Liste title, status, deadline |
| notices | GET /noor/notices | Liste date, title, detail |
| add | POST /noor/add | Corps `{"title":"Relire le chapitre","deadline":"2027-01-20T18:00"}`, réponse 202 avec queued |
| open | POST /noor/open | Corps `{}`, résultat opened. Ouvre une fenêtre locale tant que la session existe |

Chaque cours contient subject, room, start, end, type, campus. Horaires de cours et échéances en heure locale, format AAAA-MM-JJTHH:mm. Les notifications utilisent des horodatages ISO. Aucun justificatif, pièce jointe ni liste complète de notes n’est envoyé.

Le navigateur fournit les sections autorisées toutes les huit secondes via POST /bridge. La file accepte vingt tâches et des titres de 1 à 120 caractères. Le statut 202 confirme la mise en file. Vérifie ensuite la présence de la tâche dans l’application. La fermeture ou la suspension de la page peut interrompre ce transfert. Le serveur purge sa session après 35 secondes sans renouvellement. Révoquer envoie POST /revoke immédiatement. Aucun démarrage à froid par Noor.

401 indique une session absente ou expirée, 403 un jeton, une origine ou un droit invalide, 400 une donnée refusée et 413 un corps trop volumineux ou un type de contenu incorrect. Les tests utilisent des clients HTTP locaux et des exemples synthétiques. Le raccordement côté Noor reste à réaliser.
