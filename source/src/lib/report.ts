import { castlingSide } from 'chessops/chess';
import { VALUE, after, captureOf, destOf, hanging, moveOf, opposite, posOf, type Color, type Square } from './chess';
import { gameAccuracy, moveAccuracy, winPct, type EngineLine } from './evalmath';
import { explainBad, explainGood, isEndgame, type Ctx, type Note, type Tag, num } from './explain';
import { inBook, openingName, openingOf } from './book';
import { decimales, langue, pourcent, rang, t, type Langue } from './langue.svelte';
import { coupNo, type ParsedGame } from './pgn';
import { minorsAndMajors } from './chess';

export type Verdict = 'brillant' | 'tresbon' | 'meilleur' | 'excellent' | 'bon' | 'theorie' | 'force' | 'imprecision' | 'rate' | 'erreur' | 'gaffe';
export const MAUVAIS: Verdict[] = ['imprecision', 'rate', 'erreur', 'gaffe'];
export const VERDICTS: Record<Verdict, { nom: string; signe: string; couleur: string }> = {
  brillant: { get nom() { return t('Brilliant', 'Brillant', 'Brillante'); }, signe: '!!', couleur: '#1FA6C9' },
  tresbon: { get nom() { return t('Great', 'Très bon', 'Muy buena'); }, signe: '!', couleur: '#3A7FD0' },
  meilleur: { get nom() { return t('Best', 'Meilleur', 'La mejor'); }, signe: '★', couleur: '#3FA15A' },
  excellent: { get nom() { return t('Excellent', 'Excellent', 'Excelente'); }, signe: '✓', couleur: '#3FA15A' },
  bon: { get nom() { return t('Good', 'Bon', 'Buena'); }, signe: '●', couleur: '#3FA15A' },
  theorie: { get nom() { return t('Book', 'Théorie', 'Teoría'); }, signe: '≡', couleur: '#A67A4B' },
  force: { get nom() { return t('Forced', 'Forcé', 'Forzada'); }, signe: '→', couleur: '#7B8A8D' },
  imprecision: { get nom() { return t('Inaccuracy', 'Imprécision', 'Imprecisión'); }, signe: '?!', couleur: '#E9AE1C' },
  rate: { get nom() { return t('Miss', 'Occasion manquée', 'Ocasión perdida'); }, signe: '×', couleur: '#E8694F' },
  erreur: { get nom() { return t('Mistake', 'Erreur', 'Error'); }, signe: '?', couleur: '#E8812B' },
  gaffe: { get nom() { return t('Blunder', 'Gaffe', 'Error grave'); }, signe: '??', couleur: '#D8432E' },
};

export interface PlyReport {
  ply: number;
  san: string;
  uci: string;
  color: Color;
  verdict: Verdict;
  /** chances de gain des Blancs après le coup, 0–100 */
  win: number;
  cp: number | null;
  mate: number | null;
  loss: number;
  acc: number;
  note: Note;
  best?: string;
  clock?: number;
  spent?: number;
}
export type Phase = 'ouverture' | 'milieu' | 'finale';
export interface SideReport {
  precision: number | null;
  phases: Partial<Record<Phase, number>>;
  comptes: Partial<Record<Verdict, number>>;
}
export interface Lecon {
  tag: Tag;
  titre: string;
  regle: string;
  themes: string[];
  plies: number[];
  cout: number;
}
export interface Report {
  v: 2;
  game: ParsedGame;
  me: Color;
  depth: number;
  analysedAt: number;
  /** la langue des textes ; absente dans les premiers rapports, tous en français */
  langue?: Langue;
  /** la meilleure suite de chaque position, pour récrire les textes dans une autre langue */
  lignes?: EngineLine[];
  opening?: { eco: string; nom: string; bookPly: number };
  winStart: number;
  plies: PlyReport[];
  white: SideReport;
  black: SideReport;
  titre: string;
  recit: string;
  cle?: number;
  cadeaux: { recus: number; pris: number };
  lecons: Lecon[];
  positif?: string;
  temps?: string;
}

const LECONS: Record<Tag, { titre: string; regle: string; themes: string[] }> = {
  menace: {
    get titre() { return t('See what they’re attacking', 'Voir ce qu’il attaque', 'Ver qué ataca'); },
    get regle() { return t('Before every move, ask one question: what does their last move attack?', 'Avant chaque coup, une seule question : son dernier coup attaque quoi ?', 'Antes de cada jugada, una sola pregunta: ¿qué ataca su última jugada?'); },
    themes: ['hangingPiece', 'defensiveMove'],
  },
  'en-prise': {
    get titre() { return t('Count before you place', 'Compter avant de poser', 'Contar antes de colocar'); },
    get regle() { return t('Before you let go of a piece, count who can take it and who defends it. If there are more attackers, you lose it.', 'Avant de lâcher une pièce, compte qui peut la prendre et qui la défend. S’il y a plus d’attaquants, tu la perds.', 'Antes de soltar una pieza, cuenta quién puede capturarla y quién la defiende. Si hay más atacantes, la pierdes.'); },
    themes: ['hangingPiece'],
  },
  defenseur: {
    get titre() { return t('Every piece has a job', 'Chaque pièce a un travail', 'Cada pieza tiene un trabajo'); },
    get regle() { return t('Before moving a piece, ask yourself what it was protecting. If it was guarding something, find a replacement.', 'Avant de bouger une pièce, demande-toi ce qu’elle protégeait. Si elle gardait quelque chose, trouve un remplaçant.', 'Antes de mover una pieza, pregúntate qué protegía. Si defendía algo, búscale un relevo.'); },
    themes: ['capturingDefender', 'deflection', 'hangingPiece'],
  },
  ligne: {
    get titre() { return t('Watch the lines', 'Surveiller les lignes', 'Vigilar las líneas'); },
    get regle() { return t('When a piece moves, it opens the line behind it. Always check what was standing at its back.', 'Quand une pièce bouge, elle ouvre la ligne derrière elle. Regarde toujours ce qu’il y avait dans son dos.', 'Cuando una pieza se mueve, abre la línea que tiene detrás. Mira siempre qué había a su espalda.'); },
    themes: ['discoveredAttack', 'pin'],
  },
  fourchette: {
    get titre() { return t('Sniff out the forks', 'Sentir les fourchettes', 'Ver venir los ataques dobles'); },
    get regle() { return t('Two undefended pieces are an invitation. Look for squares where a single enemy piece would hit both.', 'Deux pièces sans défense, c’est une invitation. Repère les cases d’où une seule pièce adverse toucherait les deux.', 'Dos piezas sin defensa son una invitación. Busca las casillas desde las que una sola pieza rival tocaría las dos.'); },
    themes: ['fork'],
  },
  clouage: {
    get titre() { return t('Step out of the line of fire', 'Sortir des alignements', 'Salir de las alineaciones'); },
    get regle() { return t('Avoid leaving a piece in front of your king or queen on the same line as an enemy bishop, rook or queen.', 'Évite de laisser une pièce devant ton roi ou ta dame, sur la même ligne qu’un fou, une tour ou une dame adverse.', 'Evita dejar una pieza delante de tu rey o de tu dama en la misma línea que un alfil, una torre o una dama rival.'); },
    themes: ['pin'],
  },
  enfilade: {
    get titre() { return t('Step out of the line of fire', 'Sortir des alignements', 'Salir de las alineaciones'); },
    get regle() { return t('King and queen on the same line: dangerous. Move one of them before you’re forced to.', 'Roi et dame sur la même ligne : dangereux. Décale l’un des deux avant qu’on te force.', 'Rey y dama en la misma línea: peligroso. Aparta uno de los dos antes de que te obliguen.'); },
    themes: ['skewer'],
  },
  decouverte: {
    get titre() { return t('Look behind', 'Regarder derrière', 'Mirar detrás'); },
    get regle() { return t('The piece that moves isn’t always the one that attacks. Look at what was hiding behind it.', 'La pièce qui bouge n’est pas toujours celle qui attaque. Regarde celles qui étaient cachées derrière.', 'La pieza que se mueve no siempre es la que ataca. Mira las que estaban escondidas detrás.'); },
    themes: ['discoveredAttack', 'discoveredCheck', 'doubleCheck'],
  },
  piegee: {
    get titre() { return t('Keep an exit open', 'Garder une porte de sortie', 'Guardar una salida'); },
    get regle() { return t('Before sending a piece far away, make sure it can come back.', 'Avant d’envoyer une pièce loin, vérifie qu’elle pourra revenir.', 'Antes de mandar una pieza lejos, comprueba que podrá volver.'); },
    themes: ['trappedPiece'],
  },
  'mat-permis': {
    get titre() { return t('King first', 'Le roi d’abord', 'El rey primero'); },
    get regle() { return t('If your opponent can give check, look at where your king could go. No square? Immediate danger.', 'Si l’adversaire peut donner échec, regarde où ton roi pourrait aller. Aucune case ? Danger immédiat.', 'Si el rival puede dar jaque, mira adónde podría ir tu rey. ¿Ninguna casilla? Peligro inmediato.'); },
    themes: ['mateIn1', 'mateIn2'],
  },
  couloir: {
    get titre() { return t('Open a window', 'Ouvrir une fenêtre', 'Abrir una ventana'); },
    get regle() { return t('King behind three untouched pawns and rooks still on the board: push a pawn one square to give it air.', 'Roi derrière trois pions intacts et tours échangées : avance un pion d’une case pour lui donner de l’air.', 'Rey detrás de tres peones intactos y torres en juego: avanza un peón una casilla para darle aire.'); },
    themes: ['backRankMate'],
  },
  'mat-rate': {
    get titre() { return t('Finish the job', 'Finir le travail', 'Saber rematar'); },
    get regle() { return t('When their king is exposed, look at every check first. Mate almost always starts there.', 'Quand son roi est exposé, regarde d’abord tous les échecs. Le mat commence presque toujours par là.', 'Cuando su rey está expuesto, mira primero todos los jaques. El mate casi siempre empieza por ahí.'); },
    themes: ['mateIn1', 'mateIn2', 'mateIn3'],
  },
  occasion: {
    get titre() { return t('Take what you’re given', 'Prendre ce qu’on te donne', 'Aceptar los regalos'); },
    get regle() { return t('After each of their moves, first look for what is no longer defended.', 'Après chaque coup adverse, cherche d’abord ce qui n’est plus défendu.', 'Después de cada jugada rival, busca primero lo que ha quedado sin defensa.'); },
    themes: ['hangingPiece', 'fork'],
  },
  calcul: {
    get titre() { return t('See one move further', 'Voir un coup plus loin', 'Ver una jugada más allá'); },
    get regle() { return t('Picture their best reply before you play. Not the nicest one: the best one.', 'Imagine sa meilleure réponse avant de jouer. Pas la plus gentille : la meilleure.', 'Imagina su mejor respuesta antes de jugar. No la más amable: la mejor.'); },
    themes: ['short', 'defensiveMove'],
  },
  roque: {
    get titre() { return t('Castle early', 'Roquer tôt', 'Enrocar pronto'); },
    get regle() { return t('Castle before move 10. A king left in the center always ends up paying for it.', 'Roque avant le 10e coup. Un roi au centre finit toujours par le payer.', 'Enroca antes de la jugada 10. Un rey en el centro siempre acaba pagándolo.'); },
    themes: ['exposedKing', 'kingsideAttack'],
  },
  dame: {
    get titre() { return t('Keep the queen at home', 'Garder la dame au chaud', 'Guardar la dama en casa'); },
    get regle() { return t('Knights and bishops first, queen later. Otherwise they chase it while developing their pieces.', 'Cavaliers et fous d’abord, dame ensuite. Sinon il la chasse en développant ses pièces.', 'Primero caballos y alfiles, después la dama. Si no, la persiguen mientras desarrollan sus piezas.'); },
    themes: ['opening'],
  },
  developpement: {
    get titre() { return t('Get the whole team out', 'Sortir toute l’équipe', 'Sacar a todo el equipo'); },
    get regle() { return t('In the opening, move a different piece each time until everyone is out.', 'En ouverture, une pièce différente à chaque coup, jusqu’à ce que tout le monde soit sorti.', 'En la apertura, una pieza distinta en cada jugada hasta que todas hayan salido.'); },
    themes: ['opening'],
  },
  abri: {
    get titre() { return t('Leave the shelter alone', 'Laisser l’abri intact', 'No tocar el refugio'); },
    get regle() { return t('Don’t touch the pawns in front of your king without a real reason.', 'Ne touche pas aux pions devant ton roi sans une vraie raison.', 'No toques los peones que hay delante de tu rey sin una buena razón.'); },
    themes: ['kingsideAttack', 'exposedKing'],
  },
  promotion: {
    get titre() { return t('Stop the passed pawn', 'Arrêter le pion passé', 'Frenar el peón pasado'); },
    get regle() { return t('A pawn with nothing left in front of it becomes a queen. Block it early.', 'Un pion qui n’a plus personne devant lui devient une dame. Bloque-le tôt.', 'Un peón sin nadie delante se convierte en dama. Bloquéalo pronto.'); },
    themes: ['advancedPawn', 'promotion'],
  },
  initiative: {
    get titre() { return t('Play with a purpose', 'Jouer avec un but', 'Jugar con un objetivo'); },
    get regle() { return t('No idea? Improve your least active piece. It’s rarely a bad move.', 'Pas d’idée ? Améliore ta pièce la moins active. C’est rarement un mauvais coup.', '¿Sin ideas? Mejora tu pieza menos activa. Rara vez es una mala jugada.'); },
    themes: ['middlegame', 'quietMove'],
  },
  attaque: {
    get titre() { return t('Think about the king', 'Penser au roi', 'Pensar en el rey'); },
    get regle() { return t('When pieces gather around a king, look at the possible checks first, on both sides.', 'Quand des pièces s’approchent d’un roi, regarde d’abord les échecs possibles, chez toi comme en face.', 'Cuando las piezas se acercan a un rey, mira primero los jaques posibles, en los dos bandos.'); },
    themes: ['kingsideAttack', 'exposedKing', 'defensiveMove'],
  },
  reprise: {
    get titre() { return t('Recapture the right way', 'Reprendre au bon moment', 'Recapturar bien'); },
    get regle() { return t('Did they just take a piece? Look at every way to recapture first, then pick the best one.', 'On vient de te prendre une pièce ? Regarde d’abord toutes tes façons de reprendre, puis choisis la meilleure.', '¿Te acaban de capturar una pieza? Mira primero todas las formas de recapturar y elige la mejor.'); },
    themes: ['intermezzo', 'hangingPiece'],
  },
  echange: {
    get titre() { return t('Choose your trades', 'Choisir ses échanges', 'Elegir los cambios'); },
    get regle() { return t('Ahead in material: trade pieces. Behind: keep them. And don’t give your best piece for their worst one.', 'Matériel en plus : échange les pièces. Matériel en moins : garde-les. Et ne donne pas ta meilleure pièce contre la moins bonne en face.', 'Con material de más, cambia piezas. Con material de menos, consérvalas. Y no des tu mejor pieza por la peor del rival.'); },
    themes: ['middlegame', 'capturingDefender'],
  },
  passe: {
    get titre() { return t('Push your passed pawns', 'Pousser les pions passés', 'Avanzar los peones pasados'); },
    get regle() { return t('A passed pawn ties your opponent down. Push it as soon as the square in front of it is safe.', 'Un pion passé oblige l’adversaire à le surveiller. Fais-le avancer dès que la case devant lui est sûre.', 'Un peón pasado obliga al rival a vigilarlo. Avánzalo en cuanto la casilla de delante sea segura.'); },
    themes: ['advancedPawn', 'promotion'],
  },
  activite: {
    get titre() { return t('Place your pieces', 'Placer ses pièces', 'Colocar las piezas'); },
    get regle() { return t('A piece is worth the squares it controls. Before you place it, check that it won’t be chased away next move.', 'Une pièce vaut par les cases qu’elle contrôle. Avant de la poser, vérifie qu’elle ne sera pas chassée au coup suivant.', 'Una pieza vale por las casillas que controla. Antes de colocarla, comprueba que no la echarán en la jugada siguiente.'); },
    themes: ['middlegame', 'quietMove'],
  },
  case: {
    get titre() { return t('Guard your squares', 'Garder ses cases', 'Cuidar las casillas'); },
    get regle() { return t('A pawn that advances no longer defends the squares beside it. Look at who could settle there.', 'Un pion qui avance ne défend plus les cases à côté de lui. Regarde qui pourrait venir s’y installer.', 'Un peón que avanza deja de defender las casillas de al lado. Mira quién podría instalarse ahí.'); },
    themes: ['middlegame', 'quietMove'],
  },
  roi: {
    get titre() { return t('Wake up the king in the endgame', 'Réveiller le roi en finale', 'Despertar al rey en el final'); },
    get regle() { return t('Once the queens are gone, the king has little to fear: bring it toward the center and the pawns.', 'Quand les dames sont parties, le roi ne craint plus grand-chose : amène-le vers le centre et vers les pions.', 'Cuando ya no hay damas, el rey tiene poco que temer: llévalo al centro y hacia los peones.'); },
    themes: ['pawnEndgame', 'rookEndgame'],
  },
  structure: {
    get titre() { return t('Look after your pawns', 'Soigner ses pions', 'Cuidar los peones'); },
    get regle() { return t('Pawns never move back. Before you push one, ask yourself who will defend it in five moves.', 'Un pion ne recule jamais. Avant d’en bouger un, demande-toi qui le défendra dans cinq coups.', 'Un peón nunca retrocede. Antes de moverlo, pregúntate quién lo defenderá dentro de cinco jugadas.'); },
    themes: ['pawnEndgame', 'endgame'],
  },
  centre: {
    get titre() { return t('Hold the center', 'Tenir le centre', 'Dominar el centro'); },
    get regle() { return t('The squares e4, d4, e5 and d5 rule the whole board. In the opening, every move should touch them.', 'Les cases e4, d4, e5 et d5 commandent tout l’échiquier. En ouverture, chaque coup devrait y toucher.', 'Las casillas e4, d4, e5 y d5 mandan en todo el tablero. En la apertura, cada jugada debería influir en ellas.'); },
    themes: ['opening'],
  },
  finale: {
    get titre() { return t('Take care of the endgame', 'Soigner la finale', 'Cuidar el final'); },
    get regle() { return t('In the endgame, the king is an attacking piece: bring it to the center.', 'En finale, le roi est une pièce d’attaque : amène-le au centre.', 'En el final, el rey es una pieza de ataque: llévalo al centro.'); },
    themes: ['endgame'],
  },
};
export const leconDe = (t: Tag) => LECONS[t];

/** Évaluation de secours quand la partie est finie sur cette position (mat ou pat). */
export function lineAt(fen: string, lines: EngineLine[] | undefined): EngineLine[] {
  if (lines?.length) return lines;
  const pos = posOf(fen);
  // position non terminée sans évaluation : mieux vaut échouer que d'inventer un 50/50
  if (!pos.isEnd()) throw new Error('moteur.arret');
  const mate = pos.isCheckmate();
  return [{ depth: 0, cp: mate ? null : 0, mate: mate ? 0 : null, pv: [] }];
}

export function buildReport(game: ParsedGame, raw: EngineLine[][], me: Color, depth: number): Report {
  const evals = game.fens.map((f, i) => lineAt(f, raw[i]));
  const whiteWin = (i: number) => (posTurn(game.fens[i]) === 'white' ? winPct(evals[i][0]) : 100 - winPct(evals[i][0]));
  const wins = game.fens.map((_, i) => whiteWin(i));
  const plies: Omit<PlyReport, 'note'>[] = [];
  let book = true;
  let opening: Report['opening'];
  let prevLoss = 0;

  game.moves.forEach((mv, i) => {
    const fen = game.fens[i];
    const pos = posOf(fen);
    const m = moveOf(mv.uci);
    const before = evals[i];
    const next = evals[i + 1];
    const wb = winPct(before[0]);
    const wa = 100 - winPct(next[0]);
    const isBest = before[0].pv[0] === mv.uci;
    const loss = isBest ? 0 : Math.max(0, wb - wa);
    const cap = captureOf(pos, m);
    const prevUci = i ? game.moves[i - 1].uci : undefined;
    const prevCap = i ? captureOf(posOf(game.fens[i - 1]), moveOf(game.moves[i - 1].uci))?.role : undefined;

    if (book && inBook(game.fens[i + 1]) && loss < 12) {
      const o = openingOf(game.fens[i + 1]);
      if (o) opening = { eco: o[0], nom: openingName(o[1]), bookPly: i };
    } else book = false;

    const legal = [...pos.allDests().values()].reduce((s, d) => s + d.size(), 0);
    const recapture = !!cap && prevCap && moveOf(prevUci!).to === m.to;
    const gap = before[1] ? wb - winPct(before[1]) : 0;
    const mateBefore = before[0].mate !== null && before[0].mate > 0 ? before[0].mate : 0;
    const stillMate = next[0].mate !== null && next[0].mate <= 0;

    let verdict: Verdict;
    if (legal === 1) verdict = 'force';
    else if (book) verdict = 'theorie';
    else if (mateBefore && mateBefore <= 3 && !stillMate) verdict = wa < 60 ? 'gaffe' : 'rate';
    else if (loss <= 2) {
      verdict = isBest ? 'meilleur' : 'excellent';
      if (sacrifice(fen, mv.uci) && wa >= 50 && wb < 98 && loss <= 1.5) verdict = 'brillant';
      else if (isBest && gap >= 12 && !recapture && wa >= 35 && !easyCapture(fen, mv.uci) && !(before[0].mate === 1)) verdict = 'tresbon';
    } else if (loss <= 5) verdict = 'bon';
    else if (loss <= 10) verdict = 'imprecision';
    else if (prevLoss >= 10 && wa >= 45) verdict = 'rate';
    else if (loss <= 20) verdict = 'erreur';
    else verdict = 'gaffe';

    plies.push({
      ply: i, san: mv.san, uci: mv.uci, color: mv.color, verdict, win: wins[i + 1], cp: next[0].cp, mate: next[0].mate, loss,
      acc: moveAccuracy(loss), best: before[0].pv[0], clock: mv.clock, spent: mv.spent,
    });

    prevLoss = loss;
  });

  const phaseOf = phases(game.fens);
  const side = (color: Color): SideReport => {
    const mine = plies.filter((p) => p.color === color);
    const comptes: SideReport['comptes'] = {};
    for (const p of mine) comptes[p.verdict] = (comptes[p.verdict] ?? 0) + 1;
    const ph: SideReport['phases'] = {};
    for (const name of ['ouverture', 'milieu', 'finale'] as Phase[]) {
      const sel = mine.filter((p) => phaseOf(p.ply) === name);
      if (sel.length >= 2) ph[name] = gameAccuracy(wins, sel)!;
    }
    return { precision: gameAccuracy(wins, mine), phases: ph, comptes };
  };

  const lignes = evals.map((e) => ({ ...e[0], pv: e[0].pv.slice(0, 17) }));
  return ecrire({ v: 2, game, me, depth, analysedAt: Date.now(), opening, winStart: wins[0], plies, white: side('white'), black: side('black'), cadeaux: gifts(plies, me) }, lignes);
}

type Calculs = Omit<Report, 'plies' | 'titre' | 'recit' | 'lecons'> & { plies: Omit<PlyReport, 'note'>[] };
/** Tous les textes d'un rapport, dans la langue du logiciel. */
function ecrire(r: Calculs, lignes: EngineLine[]): Report {
  const { game, me } = r;
  const moved = new Set<Square>();
  const plies = r.plies.map((p, i): PlyReport => {
    const pos = posOf(game.fens[i]);
    const m = moveOf(p.uci);
    const prev = r.plies[i - 1];
    const ctx: Ctx = {
      fen: game.fens[i], uci: p.uci, before: [lignes[i]], after: [lignes[i + 1]], me, ply: i, moved: new Set(moved),
      prev: prev && { uci: prev.uci, capture: captureOf(posOf(game.fens[i - 1]), moveOf(prev.uci))?.role },
      faute: prev?.loss >= 10 ? { san: prev.san, uci: prev.uci, ply: i - 1 } : undefined,
    };
    moved.delete(m.from);
    moved.add(castlingSide(pos, m) ? destOf(pos, m) : m.to);
    return { ...p, note: MAUVAIS.includes(p.verdict) ? explainBad(ctx) : explainGood(ctx, p.verdict, false) };
  });
  const o = r.opening && openingOf(game.fens[r.opening.bookPly + 1]);
  const report: Report = {
    ...r, lignes, langue: langue(), plies, opening: r.opening && { ...r.opening, nom: o ? openingName(o[1]) : r.opening.nom },
    titre: '', recit: '', lecons: lessons(plies, me), positif: praise(plies, me, game.fens), temps: timing(plies, me, parseInt(game.timeControl ?? '') || 0),
  };
  return Object.assign(report, story(report));
}

/** Le même rapport dans la langue du logiciel : verdicts et chiffres ne bougent pas. */
export const relire = (r: Report): Report => ecrire(r, r.lignes ?? retrouver(r));

/** Une suite coupée à sept coups peut s'arrêter en plein échange : on la ramène au dernier coup sans prise. */
function calme(fen: string, pv: string[] | undefined): string[] | undefined {
  if (!pv || pv.length < 7) return pv;
  const pos = posOf(fen);
  let fin = 1;
  pv.forEach((u, i) => {
    if (!captureOf(pos, moveOf(u))) fin = i + 1;
    pos.play(moveOf(u));
  });
  return pv.slice(0, fin);
}

/** Les premiers rapports ne gardaient que les suites montrées à l'écran : on recolle la meilleure suite de chaque position. */
function retrouver(r: Report): EngineLine[] {
  const n = r.plies.length;
  const out: EngineLine[] = [];
  for (let i = n; i >= 0; i--) {
    const p = r.plies[i] as PlyReport | undefined, avant = r.plies[i - 1] as PlyReport | undefined;
    if (!p && posOf(r.game.fens[i]).isEnd()) {
      out[i] = lineAt(r.game.fens[i], undefined)[0];
      continue;
    }
    const pv = calme(r.game.fens[i], p?.note.correct ?? avant?.note.punition) ?? (p ? (p.best && p.best !== p.uci ? [p.best] : [p.uci, ...out[i + 1].pv]) : []);
    out[i] = { depth: r.depth, cp: avant ? avant.cp : 0, mate: avant ? avant.mate : null, pv };
  }
  return out;
}

const posTurn = (fen: string): Color => (fen.split(' ')[1] === 'w' ? 'white' : 'black');

function sacrifice(fen: string, uci: string): boolean {
  const pos = posOf(fen);
  const m = moveOf(uci);
  const us = pos.turn;
  const got = captureOf(pos, m);
  const next = after(pos, m);
  if (next.isEnd()) return false;
  const old = new Map(hanging(pos, us).map((h) => [h.sq, h.gain]));
  return hanging(next, us).some((h) => {
    if (VALUE[h.role] < 3) return false;
    const already = h.sq === m.to ? 0 : old.get(h.sq) ?? 0;
    return h.gain - (got ? VALUE[got.role] : 0) >= 2 && already < 2;
  });
}

function easyCapture(fen: string, uci: string): boolean {
  const pos = posOf(fen);
  const cap = captureOf(pos, moveOf(uci));
  return !!cap && hanging(pos, opposite(pos.turn)).some((h) => h.sq === cap.sq && h.gain >= VALUE[cap.role] - 1);
}

function phases(fens: string[]) {
  let mid = Infinity;
  let end = Infinity;
  fens.forEach((f, i) => {
    const pos = posOf(f);
    const n = minorsAndMajors(pos.board);
    const back = (c: Color) => pos.board[c].intersect(c === 'white' ? RANK1 : RANK8).size();
    if (mid === Infinity && (n <= 10 || back('white') < 4 || back('black') < 4)) mid = i;
    if (end === Infinity && isEndgame(pos)) end = i;
  });
  return (ply: number): Phase => (ply >= end ? 'finale' : ply >= mid ? 'milieu' : 'ouverture');
}
import { SquareSet } from 'chessops/squareSet';
const RANK1 = SquareSet.fromRank(0);
const RANK8 = SquareSet.fromRank(7);

/** Cadeaux : fautes nettes de l'adversaire, et combien ont été punies. */
function gifts(plies: Omit<PlyReport, 'note'>[], me: Color) {
  let recus = 0;
  let pris = 0;
  for (const p of plies) {
    if (p.color === me || p.loss < 10) continue;
    const r = plies[p.ply + 1];
    if (!r) continue;
    recus++;
    if (r.loss < 6) pris++;
  }
  return { recus, pris };
}

function lessons(plies: PlyReport[], me: Color): Lecon[] {
  const by = new Map<string, Lecon>();
  for (const p of plies) {
    const tag = p.note.tag;
    if (p.color !== me || !tag || !MAUVAIS.includes(p.verdict)) continue;
    const base = LECONS[tag];
    const l = by.get(base.titre) ?? { tag, titre: base.titre, regle: base.regle, themes: base.themes, plies: [], cout: 0 };
    l.plies.push(p.ply);
    l.cout += Math.max(p.loss, p.verdict === 'rate' ? 12 : 0);
    by.set(base.titre, l);
  }
  return [...by.values()].sort((a, b) => b.cout - a.cout).slice(0, 3);
}

function praise(plies: PlyReport[], me: Color, fens: string[]): string | undefined {
  const mine = plies.filter((p) => p.color === me);
  const star = mine.find((p) => p.verdict === 'brillant') ?? mine.find((p) => p.verdict === 'tresbon');
  if (star) {
    const x = `[[${star.san}|${star.uci}|${star.ply}]]. ${star.note.texte}`;
    return star.verdict === 'brillant' ? t(`Your brilliant move: ${x}`, `Ton coup brillant : ${x}`, `Tu jugada brillante: ${x}`) : t(`Your finest move: ${x}`, `Ton plus beau coup : ${x}`, `Tu mejor jugada: ${x}`);
  }
  let run = 0;
  let best = 0;
  let end = 0;
  for (const p of mine) {
    const w = me === 'white' ? p.win : 100 - p.win;
    if (w < 15) break; // dans une position perdue, ne plus perdre n'est pas un exploit
    run = p.loss <= 5 ? run + 1 : 0;
    if (run > best) (best = run), (end = p.ply);
  }
  if (best >= 4) {
    const from = coupNo(fens, end - (best - 1) * 2);
    const au = coupNo(fens, end);
    return t(`You strung together ${best} clean moves in a row, from move ${from} to move ${au}.`, `Tu as aligné ${best} coups propres d’affilée, du ${rang(from)} au ${rang(au)}.`, `Encadenaste ${best} jugadas limpias seguidas, de la ${from} a la ${au}.`);
  }
  const { recus, pris } = gifts(plies, me);
  if (pris >= 2) return t(`You punished ${pris} of your opponent’s ${recus} big mistakes.`, `Tu as puni ${pris} des ${recus} grosses fautes de ton adversaire.`, `Castigaste ${pris} de los ${recus} errores graves de tu rival.`);
  return undefined;
}

function timing(plies: PlyReport[], me: Color, depart: number): string | undefined {
  const mine = plies.filter((p) => p.color === me && p.spent !== undefined);
  if (mine.length < 8) return undefined;
  const bad = mine.filter((p) => ['gaffe', 'erreur', 'rate'].includes(p.verdict));
  const avg = (a: PlyReport[]) => a.reduce((s, p) => s + p.spent!, 0) / a.length;
  const all = avg(mine);
  const s = (x: number) => `${x < 10 ? decimales(x, 1) : Math.round(x)} s`;
  if (!bad.length) return t(`You average ${s(all)} per move, with no big mistakes. Good pace.`, `Tu joues en moyenne en ${s(all)}, sans grosse faute. Bon rythme.`, `Juegas a ${s(all)} por jugada de media, sin errores graves. Buen ritmo.`);
  const b = avg(bad);
  const last = [...mine].reverse().find((p) => p.clock !== undefined)?.clock;
  const presse = bad.filter((p) => p.clock !== undefined && p.clock < 30).length;
  if (depart >= 120 && presse >= 2 && presse >= bad.length / 2)
    return t(`${presse} of your ${bad.length} big mistakes come with less than 30 s on the clock. Play a little faster early on to save time for the end.`, `${presse} de tes ${bad.length} grosses fautes arrivent avec moins de 30 s à la pendule. Joue un peu plus vite au début pour garder du temps à la fin.`, `${presse} de tus ${bad.length} errores graves llegan con menos de 30 s en el reloj. Juega un poco más rápido al principio para guardar tiempo para el final.`);
  if (b < all * 0.6) return t(`Your mistakes come after ${s(b)} on average, against ${s(all)} for your moves overall. You play too fast at key moments.`, `Tes fautes arrivent en ${s(b)} en moyenne, contre ${s(all)} pour tes autres coups. Tu joues trop vite aux moments importants.`, `Tus errores llegan en ${s(b)} de media, frente a ${s(all)} en el resto de jugadas. Juegas demasiado rápido en los momentos importantes.`);
  if (b > all * 1.6) return t(`Your mistakes come after ${s(b)} of thought on average, against ${s(all)} usually. You see the danger but not the solution: work on your calculation.`, `Tes fautes arrivent après ${s(b)} de réflexion en moyenne, contre ${s(all)} d’habitude. Tu vois le danger, mais pas la solution : c’est du calcul à travailler.`, `Tus errores llegan tras ${s(b)} de reflexión de media, frente a ${s(all)} normalmente. Ves el peligro, pero no la solución: toca trabajar el cálculo.`);
  if (last !== undefined && depart >= 180 && last > depart * 0.5 && b < 15) {
    const n = Math.round(last);
    const x = `${Math.floor(n / 60)} min ${String(n % 60).padStart(2, '0')}`;
    return t(`You had ${x} left at the end: enough time to double-check your important moves.`, `Il te restait ${x} à la fin : tu avais le temps de vérifier tes coups importants.`, `Te quedaban ${x} al final: tenías tiempo para comprobar tus jugadas importantes.`);
  }
  if (last !== undefined && last < 30) return t(`You had ${s(last)} left at the end: the clock played against you.`, `Il te restait ${s(last)} à la fin : la pendule a joué contre toi.`, `Te ${last < 2 ? 'quedaba' : 'quedaban'} ${s(last)} al final: el reloj jugó en tu contra.`);
  return t(`You average ${s(all)} per move. Your mistakes don’t come from the clock.`, `Tu joues en moyenne en ${s(all)}. Tes fautes ne viennent pas de la pendule.`, `Juegas a ${s(all)} por jugada de media. Tus errores no vienen del reloj.`);
}

/** Le titre et le récit : qu'est-ce qui a décidé la partie ? Du scénario le plus rare au plus courant. */
function story(r: Report): Pick<Report, 'titre' | 'recit' | 'cle'> {
  const me = r.me;
  const my = (w: number) => (me === 'white' ? w : 100 - w);
  const w = [my(r.winStart), ...r.plies.map((p) => my(p.win))]; // w[i+1] = après le coup i
  const last = w[w.length - 1];
  const pc = (x: number) => pourcent(Math.round(x));
  /** « a 48% », « an 82% » */
  const an = (x: number) => `${/^(8|1[18]$)/.test(String(Math.round(x))) ? 'an' : 'a'} ${pc(x)}`;
  const res = r.game.result;
  const won = res === (me === 'white' ? '1-0' : '0-1');
  const lost = res === (me === 'white' ? '0-1' : '1-0');
  const no = (ply: number) => coupNo(r.game.fens, ply);
  /** « move 12 », « 12e coup », « jugada 12 » */
  const coup = (ply: number) => t(`move ${no(ply)}`, `${rang(no(ply))} coup`, `jugada ${no(ply)}`);
  const puce = (p: PlyReport) => `[[${p.san}|${p.uci}|${p.ply}]]`;
  const resigned = /abandon|resign/i.test(r.game.termination ?? '');
  const onTime = /temps|time/i.test(r.game.termination ?? '');
  const fin = posOf(r.game.fens[r.game.fens.length - 1]);
  const mat = fin.isCheckmate();
  const phaseOf = phases(r.game.fens);
  const mine = r.plies.filter((p) => p.color === me);
  const worst = [...mine].sort((a, b) => b.loss - a.loss)[0];
  // dans un récit, une seule faute à la fois : le texte court laisse de côté celle d'avant
  const raison = (p: PlyReport) => (MAUVAIS.includes(p.verdict) ? ` ${p.note.bref ?? p.note.texte}` : '');
  const MONTAGNES = t('A roller coaster.', 'Montagnes russes.', 'Una montaña rusa.');

  // combien de fois l'avantage est passé d'un camp à l'autre
  let camp = 0;
  let bascules = 0;
  for (const x of w) {
    const c = x > 65 ? 1 : x < 35 ? -1 : 0;
    if (c && camp && c !== camp) bascules++;
    if (c) camp = c;
  }
  // premier moment après lequel la partie ne quitte plus un camp
  const settle = (test: (x: number) => boolean) => {
    let k = w.length;
    while (k > 1 && test(w[k - 1])) k--;
    return k - 1 < r.plies.length ? Math.max(0, k - 1) : undefined;
  };

  if (lost) {
    const k = settle((x) => x < 42);
    if (last > 55)
      return {
        titre: onTime ? t('Beaten by the clock.', 'Battu par la pendule.', 'Te ganó el reloj.') : t('You were still winning.', 'Tu gagnais encore.', 'Aún ibas ganando.'), cle: worst?.ply,
        recit: t(`When the game stops, Stockfish gives you ${an(last)} chance of winning.`, `Quand la partie s’arrête, Stockfish te donne ${pc(last)} de chances de gain.`, `Cuando la partida termina, Stockfish te da un ${pc(last)} de opciones de ganar.`) + ' ' +
          (onTime ? t('The clock beat you, not your opponent.', 'C’est l’horloge qui t’a battu, pas ton adversaire.', 'Te ganó el reloj, no tu rival.') : resigned ? t('You resigned a winning position!', 'Tu as abandonné une position gagnante !', '¡Abandonaste una posición ganadora!') : t('The position was in your favor.', 'La position était pour toi.', 'La posición te favorecía.')),
      };
    if (onTime && last > 30) return { titre: t('The clock decided.', 'La pendule a tranché.', 'Decidió el reloj.'), recit: t(`Nothing was settled: you still had ${an(last)} chance when your time ran out.`, `Rien n’était joué : tu avais encore ${pc(last)} de chances quand ton temps s’est écoulé.`, `Nada estaba decidido: aún tenías un ${pc(last)} de opciones cuando se te acabó el tiempo.`), cle: worst?.ply };
    if (resigned && last > 25) return { titre: t('Resigned too soon.', 'Abandon trop rapide.', 'Abandono precipitado.'), recit: t(`You still had ${an(last)} chance when you resigned. At your level, opponents still slip up: play it out.`, `Il te restait ${pc(last)} de chances au moment d’abandonner. À ton niveau, l’adversaire se trompe encore : joue jusqu’au bout.`, `Te quedaba un ${pc(last)} de opciones al abandonar. A tu nivel, el rival todavía se equivoca: juega hasta el final.`), cle: k };
    if (k === undefined) return { titre: t('A close loss.', 'Défaite serrée.', 'Derrota ajustada.'), recit: t('The game stayed open until the very end.', 'La partie est restée ouverte jusqu’à la fin.', 'La partida estuvo abierta hasta el final.'), cle: worst?.ply };
    const p = r.plies[k];
    // la vraie faute : ma plus grosse perte autour de la bascule, tant que la partie se jouait encore
    const q = mine.filter((x) => x.ply >= k - 1 && w[x.ply] >= 25).sort((a, b) => b.loss - a.loss)[0] ?? (p.color === me ? p : r.plies[k - 1] ?? p);
    const why = raison(q);
    const peak = Math.max(...w.slice(0, k + 1));
    const cle = q.ply;
    if (q.clock !== undefined && q.clock <= 20 && q.loss >= 10 && (parseInt(r.game.timeControl ?? '') || 0) >= 120)
{
      const x = Math.max(1, Math.round(q.clock));
      return { titre: t('Lost in time trouble.', 'Perdue dans l’urgence.', 'Perdida en apuros de tiempo.'), recit: t(`You had ${x} s left on ${coup(q.ply)}, and that’s where the mistake comes.`, `Il te restait ${x} s au ${coup(q.ply)}, et la faute arrive là.`, `Te ${x < 2 ? 'quedaba' : 'quedaban'} ${x} s en la ${coup(q.ply)}, y ahí llega el error.`) + why, cle };
    }
    if (mat && (q.note.tag === 'mat-permis' || q.note.tag === 'couloir') && w[q.ply] >= 35) return { titre: t(`Surprise mate on ${coup(q.ply)}.`, `Mat surprise au ${coup(q.ply)}.`, `Mate sorpresa en la ${coup(q.ply)}.`), recit: t(`You still had ${an(w[q.ply])} chance just before.`, `Tu avais encore ${pc(w[q.ply])} de chances juste avant.`, `Justo antes aún tenías un ${pc(w[q.ply])} de opciones.`) + why, cle };
    if (bascules >= 3) return { titre: MONTAGNES, recit: t(`The advantage changed hands ${bascules === 2 ? 'twice' : `${num(bascules)} times`}. On ${coup(q.ply)}, it goes for good.`, `L’avantage a changé de camp ${bascules} fois. Au ${coup(q.ply)}, il part pour de bon.`, `La ventaja cambió de bando ${num(bascules)} veces. En la ${coup(q.ply)}, se va para siempre.`) + why, cle };
    if (peak > 78) return { titre: t(`You had it until ${coup(q.ply)}.`, `Tu la tenais jusqu’au ${coup(q.ply)}.`, `La tenías hasta la ${coup(q.ply)}.`), recit: t(`You climbed to ${an(peak)} chance before it turned.`, `Tu es monté à ${pc(peak)} de chances avant que ça tourne.`, `Llegaste a un ${pc(peak)} de opciones antes de que se torciera.`) + why, cle };
    const petits = mine.filter((x) => x.ply <= k && x.loss >= 3);
    if (Math.max(0, ...mine.filter((x) => x.ply <= k).map((x) => x.loss)) < 15 && petits.length >= 3) {
      const a = no(petits[0].ply), b = no(k), n = petits.length;
      return { titre: t('Slowly ground down.', 'Usure lente.', 'Desgaste lento.'), recit: t(`No big mistake, but ${n} small setbacks between move ${a} and move ${b}. Put together, they cost you the game.`, `Pas de grosse faute, mais ${n} petits reculs entre le ${rang(a)} et le ${rang(b)} coup. Mis bout à bout, ils coûtent la partie.`, `Ningún error grave, pero ${n} pequeños retrocesos entre la jugada ${a} y la ${b}. Sumados, cuestan la partida.`), cle };
    }
    if (q.ply < 20 && k < 22) return { titre: t('A bad start.', 'Départ manqué.', 'Mal comienzo.'), recit: t(`From ${coup(q.ply)} on, you’re chasing the game.`, `Dès le ${coup(q.ply)}, tu cours après la partie.`, `Desde la ${coup(q.ply)}, vas a remolque.`) + why, cle };
    const f = r.plies.find((x) => phaseOf(x.ply) === 'finale');
    if (f && q.ply >= f.ply && w[f.ply] >= 40) return { titre: t('Lost in the endgame.', 'Perdue en finale.', 'Perdida en el final.'), recit: t(`You reach the endgame with ${an(w[f.ply])} chance. It all comes down to ${coup(q.ply)}.`, `Tu arrives en finale avec ${pc(w[f.ply])} de chances. Tout se joue au ${coup(q.ply)}.`, `Llegas al final con un ${pc(w[f.ply])} de opciones. Todo se decide en la ${coup(q.ply)}.`) + why, cle };
    return { titre: t(`It all turns on ${coup(q.ply)}.`, `Tout bascule au ${coup(q.ply)}.`, `Todo cambia en la ${coup(q.ply)}.`), recit: t('Until then, the game was playable.', 'Jusque-là, la partie était jouable.', 'Hasta entonces, la partida era jugable.') + why, cle };
  }
  if (won) {
    const low = Math.min(...w);
    const k = settle((x) => x > 58);
    const final = mat ? ' ' + t('You finish it off with mate.', 'Tu conclus par un mat.', 'Rematas con jaque mate.') : '';
    if (last < 45) {
      const chances = t(`Stockfish gave you ${an(last)} chance at the end`, `Stockfish te donnait ${pc(last)} de chances à la fin`, `Stockfish te daba un ${pc(last)} de opciones al final`);
      const recit = chances + (onTime ? t(', but your opponent ran out of time.', ', mais ton adversaire n’avait plus de temps.', ', pero a tu rival se le acabó el tiempo.') : t('. Your opponent cracked before you did.', '. Ton adversaire a craqué avant toi.', '. Tu rival se rindió antes que tú.'));
      return { titre: onTime ? t('Won on time.', 'Gagnée à la pendule.', 'Ganada por tiempo.') : t('Won on nerves.', 'Victoire au mental.', 'Victoria de carácter.'), recit, cle: worst?.ply };
    }
    // la faute adverse qui a tout changé : la plus grosse après mon point le plus bas
    const creux = low < 22 ? w.indexOf(low) : 0;
    const don = r.plies.filter((p) => p.color !== me && p.ply >= creux && (low < 22 || p.ply === k)).sort((a, b) => b.loss - a.loss)[0];
    if (low < 22)
      return {
        titre: low < 6 ? t('Back from the dead.', 'Revenu de très loin.', 'Remontada imposible.') : t('A superb comeback.', 'Remontée magnifique.', 'Magnífica remontada.'), cle: don?.ply ?? k,
        recit: t(`You dropped to ${an(low)} chance.`, `Tu es descendu à ${pc(low)} de chances.`, `Bajaste a un ${pc(low)} de opciones.`) + ' ' +
          (don && don.loss >= 10 ? t(`On ${coup(don.ply)}, your opponent’s ${puce(don)} brings you back, and you go on to win.`, `Au ${coup(don.ply)}, ${puce(don)} de ton adversaire te relance, et tu finis par gagner.`, `En la ${coup(don.ply)}, ${puce(don)} de tu rival te devuelve a la partida, y acabas ganando.`) : t('You held on, and you won anyway.', 'Tu as tenu, et tu as gagné quand même.', 'Aguantaste, y ganaste de todos modos.')) + final,
      };
    if (bascules >= 2) return { titre: MONTAGNES, recit: t(`The advantage changed hands ${bascules === 2 ? 'twice' : `${num(bascules)} times`}, and you had the last word.`, `L’avantage a changé de camp ${bascules} fois, et c’est toi qui as eu le dernier mot.`, `La ventaja cambió de bando ${num(bascules)} veces, y tú tuviste la última palabra.`) + final, cle: k };
    if (worst && worst.loss < 10) return { titre: t('A steady win.', 'Victoire sans trembler.', 'Victoria sin temblar.'), recit: t('Not one big mistake from you, from the first move to the last.', 'Aucune grosse faute de ta part, du premier au dernier coup.', 'Ningún error grave por tu parte, de la primera a la última jugada.') + final, cle: k };
    if (k === undefined || k <= 1) return { titre: t('Under control.', 'Partie maîtrisée.', 'Partida controlada.'), recit: t('You were in charge almost the whole way.', 'Tu as eu la main presque tout du long.', 'Llevaste la iniciativa casi de principio a fin.') + final, cle: worst?.ply };
    const p = r.plies[k];
    const suite = p.color === me ? t('From there, you never let go.', 'À partir de là, tu ne rends plus la main.', 'A partir de ahí, ya no la sueltas.') : t('You never give it back.', 'Tu ne lui rends plus la main.', 'Ya no se la devuelves.');
    const offert = p.color !== me && p.loss >= 10;
    const debut = offert ? t(`${puce(p)} is the mistake that decides it.`, `${puce(p)} est la faute qui décide.`, `${puce(p)} es el error que decide.`) + raison(p) : p.color === me ? t(`You take the lead with ${puce(p)}.`, `Tu passes devant avec ${puce(p)}.`, `Tomas la delantera con ${puce(p)}.`) : t(`You take the lead after ${puce(p)}.`, `Tu passes devant après ${puce(p)}.`, `Tomas la delantera tras ${puce(p)}.`);
    const recit = `${debut} ${suite}${final}`;
    if (k < 20) return { titre: t('Won in the opening.', 'Gagnée dès l’ouverture.', 'Ganada desde la apertura.'), recit, cle: k };
    if (phaseOf(k) === 'finale') return { titre: t('Won in the endgame.', 'Gagnée en finale.', 'Ganada en el final.'), recit, cle: k };
    return { titre: offert ? t(`You seize your chance on ${coup(k)}.`, `Tu saisis ta chance au ${coup(k)}.`, `Aprovechas tu ocasión en la ${coup(k)}.`) : t(`You take over on ${coup(k)}.`, `Tu prends la main au ${coup(k)}.`, `Tomas el mando en la ${coup(k)}.`), recit, cle: k };
  }
  if (res === '1/2-1/2') {
    const hi = Math.max(...w);
    const low = Math.min(...w);
    const avant = w[w.length - 2];
    if (fin.isStalemate()) {
      if (avant > 70) return { titre: t('Stalemate: the win slips away.', 'Pat : la victoire s’envole.', 'Ahogado: la victoria se escapa.'), recit: t(`You had ${an(avant)} chance, but your last move leaves your opponent with nothing to play. With no check, it’s a draw.`, `Tu avais ${pc(avant)} de chances, mais ton dernier coup ne laisse plus rien à jouer à ton adversaire. Sans échec, c’est nulle.`, `Tenías un ${pc(avant)} de opciones, pero tu última jugada deja a tu rival sin nada que jugar. Sin jaque, son tablas.`), cle: r.plies.length - 1 };
      if (avant < 30) return { titre: t('Saved by stalemate.', 'Sauvé par le pat.', 'Salvado por el ahogado.'), recit: t('You were lost, but you had no legal move left and weren’t in check: the game is a draw.', 'Tu étais perdu, mais il ne te restait aucun coup légal et tu n’étais pas en échec : la partie est nulle.', 'Estabas perdido, pero no te quedaba ninguna jugada legal y no estabas en jaque: son tablas.'), cle: r.plies.length - 1 };
    }
    const cle = (r: string[]) => r.map((f) => f.split(' ').slice(0, 4).join(' '));
    const vues = cle(r.game.fens);
    const repete = vues.filter((x) => x === vues[vues.length - 1]).length >= 3;
    if (hi > 85) {
      const q = mine.filter((p) => p.ply >= w.indexOf(hi)).sort((a, b) => b.loss - a.loss)[0];
      if (repete && avant > 70) return { titre: t('One repetition too many.', 'Répétition de trop.', 'Una repetición de más.'), recit: t(`The same position came up three times while you had ${an(avant)} chance. When you’re winning, change your move.`, `La même position est revenue trois fois alors que tu avais ${pc(avant)} de chances. En position gagnante, change de coup.`, `La misma posición se repitió tres veces cuando tenías un ${pc(avant)} de opciones. Si vas ganando, cambia de jugada.`), cle: r.plies.length - 1 };
      return { titre: t('The win got away.', 'La victoire t’a échappé.', 'Se te escapó la victoria.'), recit: t(`You climbed to ${an(hi)} chance.`, `Tu es monté à ${pc(hi)} de chances.`, `Llegaste a un ${pc(hi)} de opciones.`) + ' ' + (q && q.loss >= 10 ? t(`On ${coup(q.ply)}, it slips away.`, `Au ${coup(q.ply)}, elle file.`, `En la ${coup(q.ply)}, se escapa.`) + raison(q) : t('Only the finish was missing.', 'Il manquait la conclusion.', 'Faltó rematar.')), cle: q?.ply };
    }
    if (low < 15) return { titre: t('A hard-earned draw.', 'Nulle arrachée.', 'Tablas peleadas.'), recit: t(`You had dropped to ${an(low)} chance. ${repete ? 'The repetition saves you: this' : 'This'} half point is a victory.`, `Tu étais tombé à ${pc(low)} de chances. ${repete ? 'La répétition te sauve : ce' : 'Ce'} demi-point est une victoire.`, `Habías caído a un ${pc(low)} de opciones. ${repete ? 'La repetición te salva: este' : 'Este'} medio punto es una victoria.`), cle: worst?.ply };
    return { titre: t('A fair split.', 'Partage équitable.', 'Reparto justo.'), recit: repete ? t('The same position came up three times, and neither side could hope for more.', 'La même position est revenue trois fois, et personne ne pouvait espérer mieux.', 'La misma posición se repitió tres veces, y nadie podía aspirar a más.') : t('Neither side ever really pulled ahead.', 'Personne n’a vraiment pris le large.', 'Nadie llegó a despegarse de verdad.'), cle: worst?.ply };
  }
  return { titre: t('Game in progress.', 'Partie en cours.', 'Partida en curso.'), recit: t(`Stockfish gives you ${an(last)} chance in the final position.`, `Stockfish te donne ${pc(last)} de chances dans la position finale.`, `Stockfish te da un ${pc(last)} de opciones en la posición final.`), cle: worst?.ply };
}
