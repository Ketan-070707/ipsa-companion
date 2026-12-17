# État du projet · 0.1.0

La PWA et son serveur de bureau fonctionnent localement. Les écrans comprennent l’accueil, le calendrier, les tâches, les examens, les notes, le simulateur, les absences, les statistiques, l’assistant, les trajets, les imports, les alertes et les paramètres.

Le moteur calcule les moyennes des évaluations, des matières et des UE avec des poids explicites. Le profil de référence reprend des pondérations publiées par un projet étudiant. Aucune hypothèse de jury n’est activée d’office.

Les échanges avec l’école et entre appareils reposent sur les fichiers. Le connecteur Noor est disponible côté Companion. La détection d’intention Ollama est facultative. Les tests utilisent des clients locaux isolés et des données fictives. Voir [limites](KNOWN_BUGS.md).

Edusign est pris en charge en lecture depuis le serveur Windows configuré. L’actualisation automatique nécessite une fenêtre visible et un espace personnel. Le tutorat distant optionnel utilise Lancer.cmd et des clés protégées par Windows.

La page Partiels présente les épreuves à venir et l’historique, avec recherche et fiche de révision. Les partiels saisis, importés par ICS ou reconnus dans le relevé Auriga local apparaissent dans le planning. La semaine en cours permet de rejoindre la prochaine épreuve. Les lignes sans créneau fiable restent consultables dans Imports.
