import { parsePgn, parseComment, startingPosition } from 'chessops/pgn';
import { parseSan } from 'chessops/san';
import { Chess, INITIAL_FEN, makeFen, makeSan, uciOf, type Color } from './chess';
import { t } from './langue.svelte';

export interface GameMove {
  san: string;
  uci: string;
  color: Color;
  /** secondes restantes à la pendule après le coup */
  clock?: number;
  /** secondes passées sur le coup */
  spent?: number;
}

export interface ParsedGame {
  id: string;
  white: string;
  black: string;
  whiteElo?: number;
  blackElo?: number;
  result: string;
  date?: string;
  termination?: string;
  timeControl?: string;
  link?: string;
  startFen: string;
  fens: string[]; // position avant chaque coup, + position finale
  moves: GameMove[];
}

/** Le numéro du coup joué au rang `ply`. Il se lit dans la position : une partie peut commencer ailleurs qu'au premier coup. */
export const coupNo = (fens: string[], ply: number) => +fens[ply].split(' ')[5];

const hash = (s: string) => {
  let h = 5381;
  let g = 52711;
  for (let i = 0; i < s.length; i++) {
    h = (h * 33) ^ s.charCodeAt(i);
    g = (g * 31) ^ s.charCodeAt(i);
  }
  return ((h >>> 0).toString(36) + (g >>> 0).toString(36)).slice(0, 12);
};

/** Une partie part du coup 1, ou d'une position donnée en tête : elle peut alors commencer à n'importe quel numéro. */
export const looksLikePgn = (s: string) => (/\[FEN "/.test(s) ? /\b\d+\.(\.\.)?\s*[a-hNBRQKO]/ : /\b1\.\s*[a-hNBRQKO]/).test(s) && s.length < 200_000;

/** Lit un PGN, même collé avec du texte autour. Renvoie un message clair en cas d'échec. */
export function readGame(raw: string): ParsedGame {
  let text = raw.replace(/\r/g, '').replace(/\u00a0/g, ' ').trim();
  const firstTag = text.search(/\[\w+ "/);
  if (firstTag > 0) text = text.slice(firstTag);
  // tout ce qui suit le résultat final n'est pas la partie
  const body = text.replace(/^(\s*\[\w+ "[^\n]*"\]\s*)+/, '');
  if (!looksLikePgn(text)) throw new Error(t('I don’t see a game in there. Paste the full PGN, the one with “1. e4 …”.', 'Je ne vois pas de partie là-dedans. Colle le PGN complet, celui qui contient « 1. e4 … ».', 'Aquí no veo ninguna partida. Pega el PGN completo, el que contiene «1. e4 …».'));
  const head = text.slice(0, text.length - body.length);
  const end = body.replace(/\{[^}]*\}/g, (c) => '_'.repeat(c.length)).search(/(?:^|\s)(1-0|0-1|1\/2-1\/2|\*)(?=\s|$)/);
  const moves = end >= 0 ? body.slice(0, end) + ' ' + body.slice(end).trim().split(/\s/)[0] : body;
  const game = parsePgn(head + '\n' + moves)[0];
  if (!game) throw new Error(t('This PGN can’t be read.', 'Ce PGN est illisible.', 'Este PGN no se puede leer.'));
  const h = game.headers;
  const variant = h.get('Variant');
  if (variant && !/^(standard|from position)$/i.test(variant)) throw new Error(t(`This game is a variant (${variant}). TCHESSE only reads standard chess.`, `Cette partie est une variante (${variant}). TCHESSE ne lit que les échecs classiques.`, `Esta partida es una variante (${variant}). TCHESSE solo lee ajedrez estándar.`));
  const start = startingPosition(h);
  if (start.isErr) throw new Error(t('The starting position of this game is not valid.', 'La position de départ de cette partie est invalide.', 'La posición inicial de esta partida no es válida.'));
  const pos = start.unwrap() as Chess;

  const tc = h.get('TimeControl') ?? '';
  const [base, inc] = tc.split('+').map((x) => parseInt(x, 10));
  const clocks: Record<Color, number | undefined> = {
    white: tc.includes('/') || !base ? undefined : base,
    black: tc.includes('/') || !base ? undefined : base,
  };

  // sans nom, « Blancs » et « Noirs » servent de repères : ils ne suivent pas la langue (voir bots/noms.ts)
  const out: ParsedGame = {
    id: '',
    white: h.get('White') ?? 'Blancs',
    black: h.get('Black') ?? 'Noirs',
    whiteElo: parseInt(h.get('WhiteElo') ?? '', 10) || undefined,
    blackElo: parseInt(h.get('BlackElo') ?? '', 10) || undefined,
    result: h.get('Result') ?? '*',
    date: (h.get('UTCDate') ?? h.get('Date'))?.replace(/\./g, '-').replace(/\?\?/g, '01'),
    termination: h.get('Termination'),
    timeControl: tc || undefined,
    link: h.get('Link') ?? undefined,
    startFen: makeFen(pos.toSetup()),
    fens: [makeFen(pos.toSetup())],
    moves: [],
  };
  let n = 0;
  for (const node of game.moves.mainline()) {
    n++;
    const move = parseSan(pos, node.san);
    if (!move) {
      const k = Math.ceil(n / 2);
      throw new Error(t(`Move ${k} (“${node.san}”) isn’t possible in this position. The PGN may be cut short.`, `Le coup n° ${k} (« ${node.san} ») est impossible dans cette position. Le PGN est peut-être tronqué.`, `La jugada ${k} («${node.san}») no es posible en esta posición. Puede que el PGN esté incompleto.`));
    }
    const color = pos.turn;
    const m: GameMove = { san: makeSan(pos, move), uci: uciOf(pos, move), color };
    // en différé, les pendules du PGN ne veulent rien dire
    const clock = tc.includes('/') ? undefined : node.comments?.map((c) => parseComment(c).clock).find((c) => c !== undefined);
    if (clock !== undefined) {
      m.clock = clock;
      const prev = clocks[color];
      if (prev !== undefined) m.spent = Math.max(0, Math.round((prev - clock + (inc || 0)) * 10) / 10);
      clocks[color] = clock;
    }
    pos.play(move);
    out.moves.push(m);
    out.fens.push(makeFen(pos.toSetup()));
  }
  if (out.moves.length < 2) throw new Error(t('This game is too short to analyze.', 'Cette partie est trop courte pour être analysée.', 'Esta partida es demasiado corta para analizarla.'));
  out.id = hash([...(out.startFen === INITIAL_FEN ? [] : [out.startFen]), out.white, out.black, h.get('Date'), out.moves.map((m) => m.uci).join('')].join('|'));
  return out;
}
