<h1 align="center">TCHESSE</h1>

<p align="center">Play, understand your games, get better.<br>Free, open source, no ads, no account. For Windows, in English, French and Spanish.</p>

<p align="center"><b>English</b> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a></p>

<p align="center"><img src="images/accueil.webp" width="860" alt="The TCHESSE home screen"></p>

## Why

Playing on Chess.com is free. Finding out why you lost is much less so: one full analysis a day, three puzzles, and the rest behind a subscription.

TCHESSE sits alongside it. You keep playing on Chess.com, and you come here to analyze and train as much as you like.

|  | Chess.com free | Chess.com paid | TCHESSE |
| --- | --- | --- | --- |
| Full game analysis | 1 a day | unlimited from Platinum | **unlimited** |
| Written explanations of the moves | not stated | on every move with Diamond | **included** |
| Rated puzzles | 3 a day | unlimited from Gold | **unlimited** |
| Puzzles against the clock | 1 a day | unlimited from Gold | **unlimited** |
| Bots | more than 20 | more than 100 from Gold | 10, tuned on real players, plus Stockfish |
| Playing real people | yes | yes | no |
| Lessons and videos | some | yes | no |

<sub>Based on [Chess.com's official help page](https://support.chess.com/en/articles/8562418-what-does-each-level-of-premium-membership-get-me), read on December 31, 2026. TCHESSE is not affiliated with Chess.com.</sub>

## Analyze

<img src="images/analyse.webp" width="860" alt="An analyzed game">

Enter your Chess.com username, no password needed: your latest games show up on their own. Stockfish goes through them on your PC, then TCHESSE explains what happened in plain words, move by move.

- Both players' accuracy, the evaluation graph, and every move rated from brilliant to blunder.
- For each mistake: why it is one, what your opponent could do about it, and what you should have played.
- You can replay your mistakes until you find the right move.

## Play bots that go wrong the way people do

<img src="images/jouer.webp" width="860" alt="Choosing a bot">

Ten bots, from 400 to 2200, each with its own metal and its own character. They learned from about 14,000 real rapid games. They don't play the best move: they play the one a person of their level would play, with mistakes that make sense.

<img src="images/partie.webp" width="860" alt="A game in progress">

The metal reacts as the game goes on. When it's over, one click analyzes it.

The eleventh opponent is Stockfish itself, at full strength. Even world champions lose to it, but nothing stops you from trying.

## Try things out in the Lab

<img src="images/labo.webp" width="860" alt="A position explained in the Lab">

A board where everything is allowed, to test an idea or explain a position to someone.

- **Set up** any position by hand, or paste a FEN or a PGN.
- **Explore**: you move both sides. Go back and play something else, and a variation appears. Add notes, arrows and marked squares in four colors, and turn Stockfish on when you want its opinion.
- **Play from here** against any bot, or Stockfish.
- **Save** your positions, or copy them with their variations, notes and arrows.

Any game you've analyzed opens in the Lab in one click.

## Train

<img src="images/puzzles.webp" width="860" alt="The puzzle modes">

- **Tailored**: puzzles taken from your own mistakes.
- **Rapid Fire**: as many puzzles as you can against the clock.
- **Revenge**: your own mistakes come back. See why the move was wrong, find the right one, keep the rule.
- **Practice**: you pick the theme and the level.
- **Create**: brand-new puzzles, taken from real tournament games.

<img src="images/rangs.webp" width="860" alt="The ranks">

## Open source

Everything is here: the app, the scripts that build its puzzles and images, and the workshop where the bots were trained. Read it, change it, share it, under [GPL 3](LICENSE).

An .exe from a stranger is a fair thing to be wary of. This one has nothing to hide: its code is in this repository, and you can [build it yourself](#build-it-yourself) rather than download it.

TCHESSE didn't invent anything. It puts together what others chose to share: [Stockfish](https://stockfishchess.org) for the analysis, and [Lichess](https://lichess.org) for the puzzles, the board and the pieces. Thanks to them.

## Install

1. Download the zip of the [latest version](../../releases/latest), then right-click it and choose **Extract All**.
2. Open `TCHESSE.exe`, and leave it in its folder.
3. If Windows shows a blue screen, click **More info**, then **Run anyway**. It only means the program isn't signed, because signing costs money.
4. The first time you open it, click **Download Stockfish**. It takes a few seconds, just once.

### Updates

When a new version comes out, TCHESSE tells you as it opens and offers to install it. Your games and settings stay as they are.

### Where Stockfish comes from

[Stockfish](https://stockfishchess.org) is the engine behind the analysis. It's free and open source. TCHESSE downloads it from the [project's official page](https://github.com/official-stockfish/Stockfish/releases), checks the file against the published fingerprint, makes sure it starts, then installs it. A new version is out? **Settings, General, Stockfish.**

### Your data

Your profile, your games and your analyses stay on your PC. TCHESSE only talks to Chess.com, to read your public games, and to GitHub, for Stockfish and new versions.

## Build it yourself

<details>
<summary>For those who want to get into the code</summary>

You need [Node](https://nodejs.org) and [Rust](https://rustup.rs).

```powershell
cd source
npm install
npx tauri build --no-bundle
```

The program ends up in `source/src-tauri/target/release/tchesse.exe`. Next to it, a `data` folder must hold two databases, too big for GitHub:

| File | Where it comes from |
| --- | --- |
| `data/puzzles.db` | the [Lichess puzzle database](https://database.lichess.org/#puzzles), run through `source/outils/construire_puzzles.py` |
| `data/parties.db` | the [Lichess tournament games](https://database.lichess.org/#broadcasts), run through `source/outils/construire_parties` |

| Folder | Contents |
| --- | --- |
| `source/` | the app: Svelte for the interface, Rust and Tauri for the rest |
| `source/outils/` | the scripts that build the puzzles, the games and the images |
| `bots/` | the workshop where the bots were trained and measured |

The code and its comments are in French. Every text shown on screen is written in all three languages, side by side.

</details>

## Licenses

The code is under [GPL 3](LICENSE), like the Lichess board (chessground and chessops) it is built on. The puzzles and games come from the open Lichess database. Several piece sets forbid commercial use: this software is given away, not sold. Details in [LICENCES.md](source/src/pieces/LICENCES.md). Mona Sans font: OFL 1.1. Phosphor icons, Svelte and Tauri: MIT.
