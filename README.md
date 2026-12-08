![Les Tablettes de Champollion](logo/logo-banniere.png)

# Les Tablettes de Champollion

Application web d'apprentissage de la lecture (CP), en **un seul fichier `index.html`**, sans dépendance, hors ligne.
Pensée pour une tablette tactile en mode paysage.

## Utilisation
Ouvrir `index.html` dans Safari / Chrome (sur iPad : l'ajouter à l'écran d'accueil pour le plein écran).

- **Accueil** : frise des 4 époques, 2 niveaux chacune, **tous accessibles** ; chaque niveau montre son trésor en partie découvert et ses étoiles.
- **Plusieurs enfants** : touchez le prénom en haut à gauche (« Qui joue ? ») pour choisir ou ajouter un enfant. Chaque enfant a sa propre progression.
- **⭐ Les étoiles** : bouton en haut à droite → progrès de chaque enfant, choisi par son prénom (étoiles, pièces de trésor, cartes maîtrisées, temps de jeu, dernières parties, cartes à retravailler).
- **3 modes**, chacun présenté par une grande carte illustrée, une consigne parlée et une main qui montre le geste (❓ pour la réentendre) :
  👀 LIRE (l'adulte valide ✓/✗), 🧩 CONSTRUIRE (glisser les tuiles dans les cases), ✍️ ÉCRIRE (tracer au doigt sur les pointillés, l'adulte valide).
- **Espace parent** : appui long de 3 s sur le 🔒 → suivi, enregistrement des sons, réglages, gestion des enfants.
- **Données** : tout est stocké en local sur l'appareil (localStorage pour la progression, IndexedDB pour les voix enregistrées). Rien n'est envoyé sur Internet.
- **Contenu** : aucune voyelle accentuée (é, è, à…) dans les cartes.

## Maths (bouton 🔢 Compter sur l’accueil)
4 niveaux, calculs générés automatiquement (résultats toujours ≥ 1) :
1. additions jusqu’à 10 · 2. soustractions jusqu’à 10 · 3. additions de 11 à 20 · 4. soustractions jusqu’à 20.

Deux modes, corrigés automatiquement (jamais punitif : 2e essai = « presque », après 2 erreurs la solution est montrée) :
- **CHOISIR** : toucher la bonne réponse parmi 4 nombres proches ;
- **TAPER** : taper le résultat sur un pavé numérique (ou au clavier).

Des jetons dans des cadres de 10 aident à compter (bleus + orange pour ajouter, barrés pour enlever) ; le bouton 🔵 les masque.
Les bornes se règlent dans `EPOQUES_MATHS` (`op`, `max`, `min`).

## Modifier le contenu
Tout est dans l'objet `EPOQUES` en haut du script :
`"ma"` syllabe · `"ma-mi(e)"` mot (tirets = syllabes, parenthèses = lettre muette) ·
`"Lé-o a vu la lu-n(e)."` phrase · `"ri=riz"` texte envoyé à la synthèse vocale pour mieux prononcer.

## Tests
```
npm i playwright   # si besoin
node tests/test.js
```
Glisser-déposer au doigt (événements tactiles réels), sauvegarde après rechargement, appui long parent, IndexedDB, rendu des 3 modes.

## Mise en ligne (GitHub Pages)
Dans GitHub : **Settings → Pages → Build and deployment → Source : Deploy from a branch → `main` / `/ (root)`**.
L'appli est alors servie en https à l'adresse `https://esapll.github.io/jeux-apprentissage-lecture-/`
(le https permet aussi l'enregistrement de la voix au micro sur iPad).

## Logo
Dans `logo/` : `logo.svg` (icône vectorielle), `logo-banniere.svg` / `.png` (logo + nom), et les icônes PNG 1024, 512, 192, 180 (écran d'accueil iPad) et 32 px.
