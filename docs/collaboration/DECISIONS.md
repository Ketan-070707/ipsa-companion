# Décisions

**Données locales.** IndexedDB et Dexie remplacent une seconde base serveur afin de garder les opérations scolaires disponibles hors connexion. Le serveur Python standard évite un environnement virtuel. Revoir ce choix si un service de synchronisation devient nécessaire.

**Interface.** Les cadres Figma initiaux utilisent Inter, une navigation de 236 px et deux colonnes sur 1440 px. La réalisation ajoute l’illustration vectorielle, les courbes et les actions. Sur mobile les commandes compactes passent dans l’en-tête et le bas d’écran. [Référence initiale](../figma.png) et [réalisation](../dashboard.png).

**Réutilisation.** Les trois dépôts de départ ont été inspectés en lecture seule. La hiérarchie des moyennes et les valeurs numériques facultatives du profil étudiant sont documentées dans [grades.md](../grades.md). Le nouveau code est indépendant. Aucun script de portail, binaire ou secret des autres projets n’est importé.

**Intégrations.** Les exports autorisés remplacent la connexion directe tant que le contrat étudiant reste inconnu. Revoir avec un schéma approuvé. Le pont local utilise des permissions temporaires. Aucun fournisseur facturé ni télémétrie.
