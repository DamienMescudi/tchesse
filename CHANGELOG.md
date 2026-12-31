# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and version numbers follow [Semantic Versioning](https://semver.org).

## [0.4.0] - 2026-12-31

### Changed

- Revenge is rebuilt around learning. It shows the move you played and why it was wrong, lets you look for a better one, explains each wrong try, then gives you the rule to remember.
- In an analysis, the main button jumps to the next key moment of the game. The arrows around it go to the start, the previous move, the next move and the end.
- Revenge comes in sets of ten positions at most. The ones you missed can be replayed at the end, with the rules to work on.

### Added

- Games against the bots are saved when they end, and listed with your Chess.com games.
- An analysis that was cut short picks up where it stopped, even after the app was closed.
- In Revenge, play out what followed your move and what the right move leads to, ask for a hint, skip a position, or open the game at that moment.
- When your answer is as good as the expected one, Revenge says so.

### Fixed

- A game against a bot that was already analyzed is no longer analyzed again.

### Removed

- The review calendar and the “Up next” boards in Revenge.

## [0.3.0] - 2026-12-31

### Added

- The Lab: set up any position or paste a FEN or a PGN, move both sides, branch into variations, add notes, arrows and marked squares, ask Stockfish, play from there, save and copy your work.
- Stockfish at full strength as an eleventh opponent.
- New versions are offered when the app opens, and install in one click.
- Any analyzed game opens in the Lab.
- Sounds can be muted by group in Settings: moves, check, results and alerts.
- Sounds for castling, promotion, check, setting a premove, draws, the last ten seconds of a game, a new rank and a finished analysis.

### Changed

- All sounds are now much softer and quieter.
- A premove no longer sounds at the same time as the move it answers.

### Fixed

- Games that don't start from the first move can now be analyzed, with the right move numbers.

## [0.2.0] - 2026-12-31

First public release.

### Added

- Analysis of your Chess.com games with Stockfish, explained in plain words, move by move.
- Ten bots, from 400 to 2200, that go wrong the way people do.
- Five puzzle modes: Tailored, Rapid Fire, Revenge, Practice and Create.
- Ranks, from Iron to Grandmaster.
- Stockfish is downloaded from its official page and checked before it is installed.
- English, French and Spanish.

[0.4.0]: https://github.com/DamienMescudi/tchesse/releases/tag/v0.4.0
[0.3.0]: https://github.com/DamienMescudi/tchesse/releases/tag/v0.3.0
[0.2.0]: https://github.com/DamienMescudi/tchesse/releases/tag/v0.2.0
