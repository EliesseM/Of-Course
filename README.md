# Of Course

Application web mobile-first, sans backend, prête pour GitHub Pages.

## Fonctionnalités
- Inventaire visuel : clic sur une carte pour basculer entre « en stock » et « à acheter ».
- Recherche, filtre par état et catégorie.
- Ajout, modification et suppression de produits.
- Date d'achat automatique lors de la validation d'un achat, modifiable depuis la fiche produit.
- Recherche Open Food Facts (nom/photo/marque/catégorie) et ajout au stock.
- Recherche par code-barres ; scan caméra via `BarcodeDetector` si le navigateur le prend en charge.
- Listes de courses multiples ; cocher un article l'ajoute au stock et actualise sa date d'achat.
- Recettes et création de liste à partir des seuls ingrédients manquants.
- Sauvegarde locale dans le navigateur et export JSON.
- PWA avec cache de l'interface (les recherches Open Food Facts nécessitent Internet).

## Déploiement GitHub Pages
1. Crée un dépôt GitHub, par exemple `of-course`.
2. Dépose à la racine `index.html`, `styles.css`, `app.js`, `manifest.webmanifest` et `sw.js`.
3. Ouvre **Settings → Pages**.
4. Dans **Build and deployment**, choisis **Deploy from a branch**, branche `main`, dossier `/ (root)`, puis **Save**.
5. Attends la publication et ouvre l'URL GitHub Pages fournie.
6. Sur smartphone, utilise « Ajouter à l'écran d'accueil ».

## Utilisation
- Clique sur une photo dans l'inventaire pour changer son état.
- Le crayon sur une carte ouvre sa fiche : nom, catégorie, URL de photo, date d'achat et état.
- Dans Catalogue, cherche un produit puis clique sur « Ajouter ». Le scan demande l'autorisation caméra.
- Dans Courses, crée une liste, ajoute les produits puis coche-les au fil des achats.
- Dans Recettes, crée une recette et sélectionne ses ingrédients. « Faire les courses » ajoute les ingrédients manquants à la liste active.
- Utilise la flèche en haut pour exporter une sauvegarde JSON.

## Données et limites
- Les données sont stockées dans `localStorage` : elles restent sur ce navigateur et cet appareil. Effacer les données du navigateur peut les supprimer. Exporte régulièrement une sauvegarde.
- Il n'y a pas de synchronisation entre appareils ni de compte utilisateur (aucun backend).
- Le scan caméra dépend du support `BarcodeDetector` du navigateur. Sur les navigateurs non compatibles, la saisie manuelle du code-barres reste disponible.
- La recherche plein texte s'appuie sur le point d'accès historique `/cgi/search.pl` d'Open Food Facts ; le v2 `/api/v2/search` documenté ne gère pas la recherche libre. Respecte les limites d'usage et identifie ton application auprès d'Open Food Facts si tu augmentes le trafic.
- Les images sont servies par Open Food Facts ou par les URL renseignées. Les résultats peuvent ne pas avoir de photo ou de catégorie fiable.
- Les catégories sont déduites automatiquement de façon approximative à partir des catégories Open Food Facts ; tu peux les corriger dans la fiche produit.

## Personnalisation
- Modifie `CATEGORIES` et `EMOJI` dans `app.js` pour adapter les catégories.
- Modifie les variables CSS dans `styles.css` pour changer les couleurs.
