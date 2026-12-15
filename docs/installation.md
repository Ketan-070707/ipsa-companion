# Installer IPSA Companion

## Sur un PC Windows

L’application fonctionne gratuitement sur ton PC. Pour installer ou mettre à jour le projet, prévois une connexion Internet, [Node.js LTS avec npm](https://nodejs.org/fr/download) et [Python pour Windows](https://www.python.org/downloads/windows/). Utilise Node.js 24 ou 26 et Python 3.11 ou plus récent. Si l’installateur de Python propose d’ajouter Python au PATH, coche cette option. Le serveur local n’utilise aucun paquet Python supplémentaire.

1. Télécharge les sources du projet et extrais le ZIP dans un **nouveau dossier dédié**, par exemple `Documents\IPSA Companion`. Ouvre ce dossier dans l’Explorateur. Les lanceurs doivent se trouver à côté de `package.json` et du dossier `frontend`.
2. Double-clique sur **Installer_IPSA_Companion.bat**. Laisse la fenêtre ouverte pendant le téléchargement des dépendances npm et la compilation. L’installateur tente ensuite de créer le raccourci Bureau **IPSA Companion**.
3. Ouvre le raccourci ou **Demarrer_IPSA_Companion.bat**. Laisse la console ouverte pendant la session. Si l’onglet ne s’ouvre pas, va sur [l’adresse locale](http://127.0.0.1:4174/) dans Chrome ou Edge.
4. Le premier écran contient des données de démonstration fictives. Ouvre **Paramètres → Créer mon espace** pour créer ton profil. Cette action remplace la démo et ses modifications. Exporte au préalable les éventuelles modifications que tu souhaites conserver.
5. Pour arrêter le serveur, reviens dans la console et utilise **Ctrl+C**.

Le raccourci Bureau démarre le serveur. L’installation de l’application depuis le menu de Chrome ou Edge crée en plus une fenêtre autonome. Le premier chargement complet prépare le cache hors connexion. Garde l’application ouverte pour les rappels. Le serveur doit être actif pour les fonctions locales qui en dépendent.

## Sauvegarder et mettre à jour

Les données restent dans le profil du navigateur, pour l’adresse exacte `http://127.0.0.1:4174`. Une autre adresse, un autre navigateur ou une fenêtre privée peuvent afficher une base différente. Ne conserve pas de données importantes en navigation privée.

1. Ouvre **Paramètres → Exporter** et range le fichier JSON dans un emplacement privé. Il contient les données et les pièces jointes en clair. Ne l’ajoute jamais au dossier de code ou à un dépôt Git.
2. Ferme les onglets, les fenêtres de l’application et le serveur. Récupère la nouvelle version du code dans le même dossier. Si tu as utilisé Git et que ta copie est propre, exécute `git pull --ff-only`.
3. Relance **Installer_IPSA_Companion.bat**. Les dossiers de compilation `node_modules` et `dist` sont reconstruits. Ne dépose jamais de fichiers personnels dans ces dossiers.
4. Démarre comme d’habitude. Si l’ancienne interface persiste, ferme toutes les fenêtres de Companion puis rouvre l’application. Utilise **Restaurer** uniquement pour remplacer le contenu de l’espace par une sauvegarde.

## Sur iPhone et Android

Le serveur Windows écoute uniquement sur le PC. Sur un téléphone, l’adresse locale du PC est donc inaccessible. Pour utiliser le téléphone, il faut une copie du contenu compilé de `dist/` servie à la racine d’une **origine HTTPS dédiée**. Un hébergement statique peut être gratuit selon l’offre et les quotas. Aucun hébergement ni domaine n’est souscrit par l’installateur.

Une personne de confiance peut héberger les seuls fichiers statiques. Ne mets aucun export, justificatif ou secret sur le serveur. Vérifie la provenance et la fiabilité du site avant d’y saisir des informations. Le code envoyé par cet hébergeur aura accès aux données locales de cette origine.

- Sur iPhone, ouvre l’adresse HTTPS dans Safari, puis utilise **Partager → Sur l’écran d’accueil**.
- Sur Android, ouvre-la dans Chrome et utilise la commande d’installation du menu.
- Ouvre ensuite l’application installée et laisse-la finir son premier chargement en ligne. Pour transférer les données, utilise l’export JSON et la restauration dans l’application installée. Les modifications restent séparées sur chaque appareil.
- Les services locaux Noor et Ollama du PC ne sont pas exposés au téléphone. Les notifications dépendent des permissions et de la mise en veille par le système.

## Diagnostic

**Diagnostic_IPSA_Companion.bat** contrôle les versions de Python, Node.js et npm, la présence des fichiers compilés et la réponse du serveur local. Il ne consulte pas tes notes.

| Symptôme | Action |
| --- | --- |
| Python ou Node.js est introuvable | Vérifie les prérequis, ferme les fenêtres de commande, relance le diagnostic. |
| Installation interrompue | Vérifie la connexion et les droits en écriture dans le dossier. Relance l’installation après avoir fermé les outils utilisant les fichiers. |
| Raccourci absent | Utilise le lanceur du dossier. Un raccourci existant qui cible une autre copie est conservé. |
| Port 4174 indisponible | Vérifie si une autre copie tourne déjà. Ferme-la normalement avant de redémarrer. |
| Espace vide après mise à jour | Vérifie le navigateur, le profil et l’adresse du premier lancement avant de restaurer un export. |

## Désinstaller

1. Si tu veux garder une copie, exporte tes données avant de continuer. Pour les effacer volontairement, utilise **Paramètres → Effacer mes données** dans chaque espace concerné. Supprime aussi les exports privés devenus inutiles.
2. Ferme les fenêtres et le serveur. Lance **Desinstaller_IPSA_Companion.bat**. Le programme te demande de taper `DESINSTALLER`. Il vérifie que les dossiers générés proviennent de son installation avant de les supprimer. Il retire le raccourci associé à cette copie lorsque c’est possible.
3. Le code source et les données du navigateur restent en place. Tu peux ensuite retirer la PWA depuis le navigateur et supprimer le dossier du projet après en avoir vérifié le contenu. Pour enlever aussi le cache et le stockage local, efface les données du site dans le navigateur concerné.

## Calendrier Edusign et clés IA sous Windows

Après une mise à jour, fermer les onglets et la console du serveur (Ctrl+C), puis relancer Lancer.cmd. Configurer_IA.cmd permet de modifier les identifiants sans arrêter le serveur. Les changements prennent effet au prochain lancement. Si les fournisseurs utilisés sont bien sur leur offre gratuite, taper OUI, puis saisir l’identifiant de compte Cloudflare, le jeton Workers AI et la clé facultative de Groq. Entrée conserve les valeurs précédentes. Les clés sont rechargées par Lancer.cmd. Demarrer_IPSA_Companion.bat reste disponible sans IA distante.

Le dossier %LOCALAPPDATA%\IPSA Companion contient les fichiers chiffrés tutor.dpapi et edusign.dpapi. Ils restent sur le même compte Windows, y compris après compilation ou désinstallation. Pour retirer un accès, fermer le serveur, supprimer uniquement le fichier concerné et révoquer les clés chez le fournisseur. Les sauvegardes du navigateur ne contiennent pas ces fichiers. Ne pas partager les jetons.

Edusign nécessite un jeton configuré sur le profil Windows et un calendrier ICS déjà importé ayant au moins un cours commun. Ouvrir Imports pour consulter le statut, actualiser ou suspendre. Les requêtes automatiques ont lieu à l’ouverture puis environ toutes les 15 minutes quand la page est visible, et au retour en ligne. Un cache de 30 secondes évite les appels rapprochés. Si le flux est invalide, les cours existants sont conservés. Une disparition sans annulation explicite ne supprime pas le cours.

Les identifiants Edusign peuvent changer entre deux lectures. Companion rapproche les créneaux par matière et horaire, puis les décalages uniques du même jour quand la salle ou la fin concorde. Un déplacement sur un autre jour sans identifiant stable peut nécessiter une correction manuelle.
