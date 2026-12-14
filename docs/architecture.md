# Architecture et choix techniques

```mermaid
flowchart LR
  CSV[ICS / CSV / PDF texte] --> W[Worker et aperçu]
  W --> UI[React + TypeScript]
  UI <--> DB[(IndexedDB par origine)]
  UI <--> M[Calculs purs et règles]
  UI --> E[Export local JSON / ICS / CSV]
  UI --> N[Centre de notifications]
  SW[Cache versionné des ressources] --> UI
  UI -->|option locale| P[Serveur Python 127.0.0.1]
  P -->|question seule| O[Ollama local]
  P <-->|droits temporaires| A[Client Noor]
```

## Frontières

Le navigateur fonctionne seul pour les fonctions scolaires. Une seule source de données locale évite les conflits entre une base Python et une copie hors ligne. Les types sont dans `frontend/model.ts`. Dexie gère le document de travail et les transactions IndexedDB. La version 1 introduit le magasin workspace, la version 2 ajoute rev à chaque entrée. Les écritures sont sérialisées et comparent la révision en transaction. En cas de conflit, exporte tes modifications, recharge et compare les données avant toute restauration. Les pièces jointes sont encodées en base64. Chaque sauvegarde réécrit le document complet, une limite pour les très grosses collections.

`frontend/grades.ts` regroupe le calcul et les simulations. `frontend/imports.ts` prépare les changements par identifiant stable. Le parsing des fichiers structurés passe par un worker, PDF.js se charge à la demande. Les alertes de `frontend/data.ts` comparent les états avant et après sauvegarde. Les écrans secondaires sont chargés à la demande. Les [guides de calcul](grades.md) et [d’import](imports.md) donnent les formats et les limites.

Le serveur Python sert uniquement les fichiers construits et les ponts locaux. Aucun service SQL ni mot de passe n’est requis. Les requêtes d’accès optionnelles ont un périmètre et une durée limités. Aucun journal d’accès nominatif. Le serveur fixe l’hôte, le port et la durée de la passerelle dans `backend/server.py`. Les valeurs initiales du profil viennent de `empty()` dans `frontend/data.ts`.

## Hors connexion et téléphone

En cas de navigation pendant une écriture, Companion tente de conserver une copie transitoire dans sessionStorage. Seul cet onglet peut la récupérer, et uniquement si la révision persistée correspond encore. Les pièces volumineuses peuvent dépasser le quota. Avant de fermer la page, attends la disparition de la barre d’enregistrement.

`scripts/cache.mjs` produit les icônes et le service worker. Son cache porte une empreinte des ressources statiques, y compris les modules différés. Il ne contient aucun export utilisateur, appel d’API ou réponse personnalisée. La nouvelle version attend la fermeture des anciennes fenêtres avant de remplacer leur cache. Si l’espace disque manque ou si le navigateur supprime les données du site, le cache et la base locale peuvent disparaître.

Une installation sur téléphone nécessite de servir le contenu de **dist** à la racine d’une origine HTTPS dédiée et maîtrisée. Construis sur ton PC, transfère uniquement le contenu statique sur un hébergement HTTPS que tu contrôles, puis ouvre son URL dans Safari et utilise Partager → Sur l’écran d’accueil. Sur Android utilise Installer dans Chrome. Ne publie jamais de sauvegarde avec le site. L’adresse 127.0.0.1 du PC est inaccessible depuis un autre appareil. Garde le serveur Python en boucle locale. Aucun hébergement n’a été souscrit. Coût local nul hors matériel et connexion, hébergement distant selon l’offre retenue. L’hébergeur peut modifier le code servi, choisis-le en conséquence.

Le site distant ne propose ni API Noor ni détection Ollama. Aucune synchronisation automatique. Exporte une sauvegarde et restaure-la en privé depuis l’application installée sur le second appareil. Vérifie la consultation hors ligne avant d’en dépendre. [Conditions d’installation des PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).
