<h1 align="center">TCHESSE</h1>

<p align="center">Jouer, comprendre ses parties, progresser.<br>Gratuit, open source, sans pub, sans compte. Pour Windows, en anglais, français et espagnol.</p>

<p align="center"><a href="README.md">English</a> · <b>Français</b> · <a href="README.es.md">Español</a></p>

<p align="center"><img src="images/accueil.webp" width="860" alt="L'accueil de TCHESSE"></p>

## Pourquoi

Sur Chess.com, jouer est gratuit. Comprendre pourquoi on a perdu l'est beaucoup moins : une analyse complète par jour, trois puzzles, et le reste sur abonnement.

TCHESSE se met à côté. Tu continues à jouer sur Chess.com, et tu viens ici pour analyser et t'entraîner autant que tu veux.

|  | Chess.com gratuit | Chess.com payant | TCHESSE |
| --- | --- | --- | --- |
| Analyse complète d'une partie | 1 par jour | illimitée dès Platinum | **illimitée** |
| Explications écrites sur les coups | non indiqué | sur tous les coups avec Diamond | **incluses** |
| Puzzles classés | 3 par jour | illimités dès Gold | **illimités** |
| Puzzles contre la montre | 1 par jour | illimités dès Gold | **illimités** |
| Bots | plus de 20 | plus de 100 dès Gold | 10, réglés sur de vrais joueurs, plus Stockfish |
| Jouer contre de vraies personnes | oui | oui | non |
| Cours et vidéos | un peu | oui | non |

<sub>D'après l'[aide officielle de Chess.com](https://support.chess.com/en/articles/8562418-what-does-each-level-of-premium-membership-get-me), lue le 31 décembre 2026. TCHESSE n'a aucun lien avec Chess.com.</sub>

## Analyser

<img src="images/analyse.webp" width="860" alt="Une partie analysée">

Donne ton pseudo Chess.com, sans mot de passe : tes dernières parties arrivent toutes seules. Stockfish les relit sur ton PC, puis TCHESSE explique en mots simples ce qui s'est passé, coup par coup.

- La précision des deux joueurs, la courbe de la partie, les coups classés de brillant à gaffe.
- Pour chaque erreur : pourquoi c'en est une, ce que l'adversaire pouvait faire, et ce qu'il fallait jouer.
- Tu peux rejouer tes erreurs jusqu'à trouver le bon coup.

## Jouer contre des bots qui se trompent comme des humains

<img src="images/jouer.webp" width="860" alt="Le choix du bot">

Dix bots, de 400 à 2200, chacun avec son métal et son caractère. Ils ont appris sur environ 14 000 vraies parties rapides. Ils ne jouent pas le meilleur coup : ils jouent celui qu'une personne de leur niveau jouerait, avec des erreurs qui ont une logique.

<img src="images/partie.webp" width="860" alt="Une partie en cours">

Le métal réagit pendant la partie. À la fin, un clic suffit pour l'analyser.

Le onzième adversaire, c'est Stockfish lui-même, à pleine puissance. Même les champions du monde perdent contre lui, mais rien ne t'empêche d'essayer.

## Tout essayer dans le labo

<img src="images/labo.webp" width="860" alt="Une position expliquée dans le labo">

Un échiquier où tout est permis, pour tester une idée ou expliquer une position à quelqu'un.

- **Placer** : pose les pièces à la main, ou colle une position (FEN) ou une partie (PGN).
- **Explorer** : tu joues les deux camps. Reviens en arrière, joue autre chose, et une variante se crée. Ajoute des notes, des flèches et des cases de quatre couleurs, et allume Stockfish quand tu veux son avis.
- **Jouer d'ici** contre n'importe quel bot, ou contre Stockfish.
- **Enregistrer** tes positions, ou les copier avec leurs variantes, leurs notes et leurs flèches.

Une partie analysée s'ouvre dans le labo en un clic.

## S'entraîner

<img src="images/puzzles.webp" width="860" alt="Les modes de puzzles">

- **Sur mesure** : des puzzles tirés de tes propres erreurs.
- **Rafale** : le plus de puzzles possible contre la montre.
- **Revanche** : tes propres erreurs reviennent. Vois pourquoi le coup était mauvais, trouve le bon, garde la règle.
- **Libre** : tu choisis le thème et le niveau.
- **Créer** : des puzzles inédits, tirés de vraies parties de tournoi.

<img src="images/rangs.webp" width="860" alt="Les rangs">

## Open source

Tout est là : le logiciel, les scripts qui fabriquent ses puzzles et ses images, et l'atelier où les bots ont été entraînés. Lis-le, modifie-le, partage-le, sous licence [GPL 3](LICENSE).

Un .exe qui vient d'un inconnu, c'est normal de s'en méfier. Celui-ci n'a rien à cacher : son code est dans ce dépôt, et tu peux le [compiler toi-même](#compiler-soi-même) au lieu de le télécharger.

TCHESSE n'a rien inventé. Il rassemble ce que d'autres ont choisi de partager : [Stockfish](https://stockfishchess.org) pour l'analyse, et [Lichess](https://lichess.org) pour les puzzles, l'échiquier et les pièces. Merci à eux.

## Installer

1. Télécharge le zip de la [dernière version](../../releases/latest), puis clic droit et **Extraire tout**.
2. Ouvre `TCHESSE.exe` en le laissant dans son dossier.
3. Si Windows affiche un écran bleu, clique sur **Informations complémentaires**, puis **Exécuter quand même**. Ça veut seulement dire que le programme n'est pas signé, car la signature est payante.
4. Au premier lancement, clique sur **Download Stockfish**. Ça prend quelques secondes, une seule fois.
5. Le logiciel s'ouvre en anglais. Pour le français : **Settings**, **General**, **Language**.

### Les mises à jour

Quand une nouvelle version sort, TCHESSE le dit à l'ouverture et propose de l'installer. Tes parties et tes réglages ne bougent pas.

### D'où vient Stockfish

[Stockfish](https://stockfishchess.org) est le moteur qui calcule les analyses. Il est libre et gratuit. TCHESSE le télécharge depuis la [page officielle du projet](https://github.com/official-stockfish/Stockfish/releases), compare le fichier à l'empreinte publiée, vérifie qu'il démarre, puis l'installe. Une nouvelle version sort ? **Réglages, Général, Stockfish.**

### Tes données

Ton profil, tes parties et tes analyses restent sur ton PC. TCHESSE ne parle qu'à Chess.com, pour lire tes parties publiques, et à GitHub, pour Stockfish et les nouvelles versions.

## Compiler soi-même

<details>
<summary>Pour ceux qui veulent toucher au code</summary>

Il faut [Node](https://nodejs.org) et [Rust](https://rustup.rs).

```powershell
cd source
npm install
npx tauri build --no-bundle
```

Le programme sort dans `source/src-tauri/target/release/tchesse.exe`. À côté de lui, un dossier `data` doit contenir deux bases, trop grosses pour GitHub :

| Fichier | D'où il vient |
| --- | --- |
| `data/puzzles.db` | la [base de puzzles Lichess](https://database.lichess.org/#puzzles), passée dans `source/outils/construire_puzzles.py` |
| `data/parties.db` | les [parties de tournois Lichess](https://database.lichess.org/#broadcasts), passées dans `source/outils/construire_parties` |

| Dossier | Contenu |
| --- | --- |
| `source/` | le logiciel : Svelte pour l'écran, Rust et Tauri pour le reste |
| `source/outils/` | les scripts qui fabriquent les puzzles, les parties et les images |
| `bots/` | l'atelier où les bots ont été entraînés et mesurés |

</details>

## Licences

Le code est sous [GPL 3](LICENSE), comme l'échiquier de Lichess (chessground et chessops) sur lequel il repose. Les puzzles et les parties viennent de la base libre de Lichess. Plusieurs jeux de pièces interdisent l'usage commercial : ce logiciel se donne, il ne se vend pas. Le détail est dans [LICENCES.md](source/src/pieces/LICENCES.md). Police Mona Sans : OFL 1.1. Icônes Phosphor, Svelte et Tauri : MIT.
