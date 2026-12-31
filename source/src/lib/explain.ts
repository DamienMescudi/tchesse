// La voix de TCHESSE : traduit une position et des variantes en phrases simples, dans la langue du logiciel.
// Chaque phrase est écrite pour sa langue, pas traduite mot à mot : t(anglais, français, espagnol).
import { castlingSide } from 'chessops/chess';
import {
  VALUE, after, attackersTo, attacksOf, captureOf, destOf, hanging, makeSan, makeSquare, minorsAndMajors, moveOf, opposite, posOf, see,
  squareFile, squareRank, uciOf, withTurn, type Capture, type Chess, type Color, type Role, type Square,
} from './chess';
import { makeFen } from 'chessops/fen';
import { colonne, centre, doubles, ecart, idees, passage, passe, portee, rangee, trou, type Genre } from './idees';
import { ledger, motifOf, opensLine, prenable, type Ledger, type Motif } from './tactics';
import { winPct, type EngineLine } from './evalmath';
import { enumere, langue, t, type Langue } from './langue.svelte';

export type Tag =
  | 'mat-permis' | 'mat-rate' | 'couloir' | 'menace' | 'en-prise' | 'defenseur' | 'ligne' | 'fourchette' | 'clouage' | 'enfilade'
  | 'decouverte' | 'piegee' | 'calcul' | 'occasion' | 'roque' | 'dame' | 'developpement' | 'abri' | 'promotion' | 'initiative' | 'finale'
  | 'attaque' | 'reprise' | 'echange' | 'passe' | 'activite' | 'case' | 'roi' | 'structure' | 'centre';

export interface Arrow {
  from: string;
  to: string;
  ton: 'mal' | 'bien';
}
export interface Note {
  titre: string;
  texte: string;
  /** le texte sans le rappel de la faute d'avant, pour un récit */
  bref?: string;
  mieux?: string;
  tag?: Tag;
  cases: { sq: string; ton: 'mal' | 'bien' }[];
  fleches: Arrow[];
  /** suite qui punit le coup, depuis la position APRÈS le coup */
  punition?: string[];
  /** bonne suite, depuis la position AVANT le coup */
  correct?: string[];
}

const NOMS: Record<Langue, Record<Role, string>> = {
  en: { pawn: 'pawn', knight: 'knight', bishop: 'bishop', rook: 'rook', queen: 'queen', king: 'king' },
  fr: { pawn: 'pion', knight: 'cavalier', bishop: 'fou', rook: 'tour', queen: 'dame', king: 'roi' },
  es: { pawn: 'peón', knight: 'caballo', bishop: 'alfil', rook: 'torre', queen: 'dama', king: 'rey' },
};
const NUMS: Record<Langue, string[]> = {
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'],
  fr: ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit'],
  es: ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'],
};
const nom = (r: Role) => NOMS[langue()][r];
const noms = (r: Role) => t(`${nom(r)}s`, `${nom(r)}s`, r === 'pawn' ? 'peones' : r === 'bishop' ? 'alfiles' : r === 'king' ? 'reyes' : `${nom(r)}s`);
export const num = (n: number) => NUMS[langue()][n] ?? String(n);
/** la tour et la dame sont féminines, en français comme en espagnol */
const fem = (r: Role) => r === 'rook' || r === 'queen';
const accord = (r: Role, m: string, f: string) => (fem(r) ? f : m);
const pron = (r: Role) => (fem(r) ? 'elle' : 'il');
const cap1 = (s: string) => s[0].toUpperCase() + s.slice(1);
/** « on e5 », « en e5 » */
const sur = (s: Square) => `${t('on', 'en', 'en')} ${makeSquare(s)}`;
const del = (s: string) => (s.startsWith('el ') ? `del ${s.slice(3)}` : `de ${s}`);
/** relie deux verbes ; en espagnol, « y » devient « e » devant un i */
const et = (suite: string) => `${t('and', 'et', /^i/.test(suite) ? 'e' : 'y')} ${suite}`;
/** ce qui suit les deux-points ne sert que de précision */
const court = (s: string) => s.split(/ ?: /)[0];

class Voix {
  tu: boolean;
  constructor(public me: Color, public mover: Color) {
    this.tu = me === mover;
  }
  /** pièce du camp qui vient de jouer. En anglais, « your » est toujours à moi et « their » toujours à l'adversaire. */
  mien(r: Role) {
    return t(`${this.tu ? 'your' : 'their'} ${nom(r)}`, `${this.tu ? accord(r, 'ton', 'ta') : accord(r, 'son', 'sa')} ${nom(r)}`, `${this.tu ? 'tu' : 'su'} ${nom(r)}`);
  }
  /** pièce du camp d'en face */
  autre(r: Role) {
    return t(
      `${this.tu ? 'their' : 'your'} ${nom(r)}`,
      this.tu ? `${accord(r, 'le', 'la')} ${nom(r)} adverse` : `${accord(r, 'ton', 'ta')} ${nom(r)}`,
      this.tu ? `${accord(r, 'el', 'la')} ${nom(r)} rival` : `tu ${nom(r)}`,
    );
  }
  de(c: Color, r: Role) {
    return c === this.mover ? this.mien(r) : this.autre(r);
  }
  /** le premier texte si c'est moi qui joue, le second si c'est l'adversaire */
  v(tu: string, il: string) {
    return this.tu ? tu : il;
  }
}

/** Qui agit, et quand : le coup (« attaque »), moi (« tu attaques »), ou un coup qui n'a pas été joué (« attaquait »). */
export type Forme = 'il' | 'tu' | 'passe';
/** Un verbe dans chaque langue. Anglais : « take|takes|taken » ; français et espagnol : « prend|prenait|prends ». */
export type Verbe = (en: string, fr: string, es: string) => string;
const verbes = (forme: Forme): Verbe => (en, fr, es) => t(en, fr, es).split('|')[langue() === 'en' ? { tu: 0, il: 1, passe: 2 }[forme] : { il: 0, passe: 1, tu: 2 }[forme]];
/** Un but complet : en anglais, le coup qui n'a pas été joué « would have taken ». */
const suppose = (forme: Forme, texte: string) => (forme === 'passe' ? t(`would have ${texte}`, texte, texte) : texte);

const fenOf = (p: Chess) => makeFen(p.toSetup());
const chip = (pos: Chess, uci: string) => `[[${makeSan(pos, moveOf(uci))}|${uci}]]`;

function net(perdu: Role[], gagne: Role[]): [Role[], Role[]] {
  const a = [...perdu].sort((x, y) => VALUE[y] - VALUE[x]);
  const b = [...gagne].sort((x, y) => VALUE[y] - VALUE[x]);
  for (const same of [(x: Role, y: Role) => x === y, (x: Role, y: Role) => VALUE[x] === VALUE[y]])
    for (let i = a.length - 1; i >= 0; i--) {
      const j = b.findIndex((r) => same(r, a[i]));
      if (j >= 0) a.splice(i, 1), b.splice(j, 1);
    }
  return [a, b];
}

function liste(rs: Role[]): string {
  const count = new Map<Role, number>();
  for (const r of rs) count.set(r, (count.get(r) ?? 0) + 1);
  return enumere([...count].map(([r, n]) => (n === 1 ? `${t('a', accord(r, 'un', 'une'), accord(r, 'un', 'una'))} ${nom(r)}` : `${num(n)} ${noms(r)}`)));
}

/** « un cavalier », « la qualité », « la dame contre une tour et un fou »… */
function butin(perdu: Role[], gagne: Role[]): string {
  const [a, b] = net(perdu, gagne);
  if (!a.length) return t('material', 'du matériel', 'material');
  if (!b.length) return liste(a);
  if (a.length === 1 && b.length === 1 && a[0] === 'rook' && VALUE[b[0]] === 3) return t(`the exchange (a rook for a ${nom(b[0])})`, `la qualité (une tour contre un ${nom(b[0])})`, `la calidad (una torre por un ${nom(b[0])})`);
  return `${liste(a)} ${t('for', 'contre', 'por')} ${liste(b)}`;
}

const paire = (v: Voix, side: Color, board: Chess['board'], targets: Square[]) => {
  const names = targets.map((x) => v.de(side, board.getRole(x)!));
  if (names.length === 2 && names[0] === names[1]) {
    const r = board.getRole(targets[0])!, moi = side === v.me;
    return t(
      `${moi ? 'your' : 'their'} two ${noms(r)}`,
      moi ? `tes deux ${noms(r)}` : v.tu ? `les deux ${noms(r)} adverses` : `ses deux ${noms(r)}`,
      moi ? `tus dos ${noms(r)}` : v.tu ? `${accord(r, 'los', 'las')} dos ${noms(r)} rivales` : `sus dos ${noms(r)}`,
    );
  }
  return enumere(names);
};

export interface Ctx {
  fen: string;
  uci: string;
  before: EngineLine[];
  after: EngineLine[];
  me: Color;
  ply: number;
  /** le coup d'avant et la pièce qu'il a prise */
  prev?: { uci: string; capture?: Role };
  /** cases d'où sont parties les pièces déjà bougées, suivies jusqu'à leur case actuelle */
  moved: Set<Square>;
  /** le coup d'avant, quand c'était une faute de l'adversaire */
  faute?: { san: string; uci: string; ply: number };
}

const homeMinors = (pos: Chess, c: Color) => {
  const rank = c === 'white' ? 0 : 7;
  let n = 0;
  for (const s of pos.board[c].intersect(pos.board.knight.union(pos.board.bishop))) if (squareRank(s) === rank) n++;
  return n;
};
const isOpening = (pos: Chess, ply: number) => ply < 24 && minorsAndMajors(pos.board) > 10;
export const isEndgame = (pos: Chess) => minorsAndMajors(pos.board) <= 6;

export interface But {
  texte: string;
  motif?: Motif;
  fort: boolean;
  genre: Genre;
  /** la pièce sauvée ou visée */
  cible?: { role: Role; sq: Square };
}

/** Ce que fait un coup, sous forme de verbe conjugué. */
export function purpose(c: Ctx, uci: string, pv: string[], line: EngineLine | undefined, forme: Forme): But {
  const pos = posOf(c.fen);
  const m = moveOf(uci);
  const us = pos.turn;
  const foe = opposite(us);
  const v = new Voix(c.me, us);
  const V = verbes(forme);
  const past = forme === 'passe';
  const next = after(pos, m);
  const to = destOf(pos, m);
  const role = pos.board.getRole(m.from)!;
  const cap = captureOf(pos, m);
  const motif = motifOf(pos, m);
  const L = ledger(c.fen, pv.length ? pv : [uci]);
  const F = (genre: Genre, texte: string, fort = true, cible?: But['cible']): But => ({ texte: suppose(forme, texte), motif, fort, genre, cible });

  const prend = V('take|takes|taken', 'prend|prenait|prends', 'captura|capturaba|capturas');
  const attaque = V('attack|attacks|attacked', 'attaque|attaquait|attaques', 'ataca|atacaba|atacas');
  const gagne = V('win|wins|won', 'gagne|gagnait|gagnes', 'gana|ganaba|ganas');
  const cloue = V('pin|pins|pinned', 'cloue|clouait|cloues', 'clava|clavaba|clavas');
  const donne = V('give|gives|given', 'donne|donnait|donnes', 'da|daba|das');
  /** « une fourchette qui gagne une tour » */
  const qui = (gain: string) => t(`winning ${gain}`, `qui ${past ? 'gagnait' : 'gagne'} ${gain}`, `que ${past ? 'ganaba' : 'gana'} ${gain}`);
  const clouer = (devant: Role, derriere: Role) => `${cloue} ${v.autre(devant)} ${t('to', 'devant', 'contra')} ${v.autre(derriere)}`;

  if (next.isCheckmate()) return F('mat', V('deliver|delivers|delivered', 'fait|faisait|fais', 'da|daba|das') + t(' checkmate', ' échec et mat', ' jaque mate') + (motif?.kind === 'mat' && motif.couloir ? t(' on the back rank', ' sur la dernière rangée', ' en la última fila') : ''));
  if (line?.mate && line.mate > 0) return F('mat', V('force|forces|forced', 'lance|lançait|lances', 'fuerza|forzaba|fuerzas') + t(` mate in ${line.mate}`, ` un mat forcé en ${line.mate} coups`, ` el mate en ${line.mate}`));

  const recapture = cap && c.prev?.capture && moveOf(c.prev.uci).to === m.to;
  if (recapture && L.net <= VALUE[cap.role]) return F('reprise', `${V('recapture|recaptures|recaptured', 'reprend|reprenait|reprends', 'recaptura|recapturaba|recapturas')} ${v.autre(cap.role)} ${sur(cap.sq)}`, false);

  // un pion « gagné » cinq coups plus loin n'est pas une explication : on exige une prise nette ou un vrai motif
  const direct = !!cap && L.firstWin?.index === 0;
  const clean = direct && see(pos.board, m.from, m.to) >= 1;
  if (L.net >= 2 || (L.net >= 1 && (clean || L.promoted || motif))) {
    const gain = butin(L.won, L.lost);
    const b = next.board;
    switch (motif?.kind) {
      case 'gratuit': {
        const r = motif.victim.role;
        return F('gain', `${prend} ${v.autre(r)} ${sur(motif.victim.sq)}, ${t(`which ${past ? 'was' : 'is'} ${motif.defended ? 'poorly defended' : 'undefended'}`, motif.defended ? `mal ${accord(r, 'défendu', 'défendue')}` : `que personne ne ${past ? 'défendait' : 'défend'}`, motif.defended ? `mal ${accord(r, 'defendido', 'defendida')}` : `que nadie ${past ? 'defendía' : 'defiende'}`)}`);
      }
      case 'fourchette': {
        const deux = paire(v, foe, b, motif.targets);
        return F('gain', t(`${attaque} ${deux} at the same time: a fork ${qui(gain)}`, `${attaque} à la fois ${deux} : une fourchette ${qui(gain)}`, `${attaque} a la vez ${deux}: un ataque doble ${qui(gain)}`));
      }
      case 'clouage':
        return F('gain', `${clouer(b.getRole(motif.pin.front)!, b.getRole(motif.pin.back)!)} ${et(gagne)} ${gain}`);
      case 'enfilade': {
        const x = v.autre(b.getRole(motif.pin.front)!), y = v.autre(b.getRole(motif.pin.back)!);
        return F('gain', t(`${attaque} ${x} with ${y} behind it: a skewer ${qui(gain)}`, `${attaque} ${x} avec ${y} derrière : une enfilade ${qui(gain)}`, `${attaque} ${x} con ${y} detrás: una enfilada ${qui(gain)}`));
      }
      case 'decouverte': {
        const x = v.mien(b.getRole(motif.slider)!), y = v.autre(b.getRole(motif.target)!), ouvre = V('open|opens|opened', 'ouvre|ouvrait|ouvres', 'abre|abría|abres');
        return F('gain', t(`${ouvre} ${x}’s line to ${y}: a discovered attack ${qui(gain)}`, `${ouvre} la ligne de ${x} sur ${y} : une attaque à la découverte ${qui(gain)}`, `${ouvre} la línea de ${x} sobre ${y}: un ataque a la descubierta ${qui(gain)}`));
      }
      case 'defenseur': {
        const r = b.getRole(motif.victim)!, x = v.autre(r);
        return F('gain', `${V('remove|removes|removed', 'supprime|supprimait|supprimes', 'elimina|eliminaba|eliminas')} ${t(`the defender of ${x}`, `le défenseur ${fem(r) || !v.tu ? 'de ' + x : 'du ' + x.slice(3)}`, `el defensor ${del(x)}`)} ${et(gagne)} ${gain}`);
      }
      case 'piegee':
        return F('gain', `${V('trap|traps|trapped', 'enferme|enfermait|enfermes', 'encierra|encerraba|encierras')} ${v.autre(b.getRole(motif.victim)!)} ${sur(motif.victim)}${t(': no escape square left', ' : plus aucune case de repli', ': sin casillas de escape')}`);
      case 'promotion':
        return F('gain', V('promote|promotes|promoted', 'transforme|transformait|transformes', 'corona|coronaba|coronas') + t(' the pawn', ' le pion', ' el peón'));
    }
    if (L.promoted) return F('gain', V('bring|brings|brought', 'mène|menait|mènes', 'lleva|llevaba|llevas') + t(' a pawn to promotion', ' un pion à la promotion', ' un peón a la coronación'));
    if (cap && direct) {
      const seul = gain === liste([cap.role]);
      return F('gain', `${prend} ${v.autre(cap.role)} ${sur(cap.sq)}${seul ? (clean ? t(' at no risk', ' sans rien risquer', ' sin arriesgar nada') : '') : ` ${et(gagne)} ${gain} ${t('overall', 'au total', 'en total')}`}`);
    }
    return F('gain', `${gagne} ${gain}${L.firstWin && L.firstWin.index > 0 ? t(' in a few moves', ' en quelques coups', ' en pocas jugadas') : ''}`);
  }

  if (cap && VALUE[cap.role] === VALUE[role] && (role !== 'pawn' || !clean) && attackersTo(next.board, to, foe).nonEmpty()) {
    const echange = V('trade|trades|traded', 'échange|échangeait|échanges', 'cambia|cambiaba|cambias');
    const centre_ = role === 'pawn' && [2, 3, 4, 5].includes(squareFile(to)) ? t(' in the center', ' au centre', ' en el centro') : '';
    return F('echange', `${echange} ${cap.role === role ? memes(role) + centre_ : `${v.mien(role)} ${t('for', 'contre', 'por')} ${v.autre(cap.role)}`}`, false);
  }
  if (castlingSide(pos, m)) {
    const x = v.mien('king'), y = v.mien('rook');
    return F('roque', V('castle|castles|castled', 'roque|roquait|roques', 'enroca|enrocaba|enrocas') + t(past ? `: ${x} safe and ${y} in the game` : `: ${x} is safe and ${y} joins the game`, past ? ` : ${x} était à l’abri et ${y} entrait en jeu` : ` : ${x} est à l’abri et ${y} entre en jeu`, past ? `: ${x} quedaba a salvo y ${y} entraba en juego` : `: ${x} queda a salvo y ${y} entra en juego`), false);
  }

  // sauver une pièce menacée
  const danger = hanging(pos, us).filter((h) => h.gain >= 1);
  if (danger.length) {
    const still = new Map(hanging(next, us).map((h) => [h.sq, h]));
    const own = danger.find((h) => h.sq === m.from);
    // ce que le coup réellement joué laisse tomber et que celui-ci garde
    const dropped = uci === c.uci ? [] : hanging(after(pos, moveOf(c.uci)), us).filter((h) => next.board.getColor(h.sq) === us && h.sq !== to && !still.has(h.sq) && attacksOf(next.board, to).has(h.sq));
    const saved = danger.find((h) => h.sq !== m.from && next.board.getColor(h.sq) === us && !still.has(h.sq)) ?? dropped[0];
    if (own && !still.has(to) && VALUE[own.role] >= 3) {
      const x = v.mien(own.role), met = V('get|gets|gotten', 'met|mettait|mets', 'pone|ponía|pones');
      const garde = V('keep|keeps|kept', 'garde|gardait|gardes', 'conserva|conservaba|conservas');
      return F('abri', t(`${met} ${x} out of danger`, `${met} ${x}, ${accord(own.role, 'attaqué', 'attaquée')}, à l’abri`, `${met} a salvo ${x} ${accord(own.role, 'atacado', 'atacada')}`) + (saved ? t(` and ${garde} ${v.mien(saved.role)} on ${makeSquare(saved.sq)} protected`, ` et ${garde} ${v.mien(saved.role)} en ${makeSquare(saved.sq)}`, ` y ${garde} ${v.mien(saved.role)} en ${makeSquare(saved.sq)}`) : ''), true, { role: own.role, sq: own.sq });
    }
    if (saved) {
      const x = nom(saved.role), protege = V('defend|defends|defended', 'protège|protégeait|protèges', 'defiende|defendía|defiendes');
      return F('protege', t(`${protege} ${v.v('your', 'their')} attacked ${x} ${sur(saved.sq)}`, `${protege} ${v.mien(saved.role)} ${sur(saved.sq)}, ${accord(saved.role, 'attaqué', 'attaquée')}`, `${protege} ${v.mien(saved.role)} ${accord(saved.role, 'atacado', 'atacada')} ${sur(saved.sq)}`), true, { role: saved.role, sq: saved.sq });
    }
  }
  if (pos.isCheck()) {
    if (cap && pos.ctx().checkers.has(cap.sq)) return F('pare', prend + t(' the piece giving check', ' la pièce qui donnait échec', ' la pieza que daba jaque'), false);
    if (role === 'king') return F('pare', `${V('move|moves|moved', 'met|mettait|mets', 'saca|sacaba|sacas')} ${v.mien('king')} ${t('out of check', 'à l’abri de l’échec', 'del jaque')}`, false);
    return F('pare', `${V('block|blocks|blocked', 'bloque|bloquait|bloques', 'bloquea|bloqueaba|bloqueas')} ${t('the check with', 'l’échec avec', 'el jaque con')} ${v.mien(role)}`, false);
  }

  const bits: { genre: Genre; dit: string; cible?: But['cible'] }[] = [];
  const dit = (genre: Genre, texte: string, cible?: But['cible']) => bits.push({ genre, dit: texte, cible });
  const tranquille = !hanging(next, us).some((h) => h.sq === to);
  if ((role === 'knight' || role === 'bishop') && rangee(m.from, us) === 0) dit('developpe', `${V('develop|develops|developed', 'développe|développait|développes', 'desarrolla|desarrollaba|desarrollas')} ${v.mien(role)}`);
  if (motif?.kind === 'clouage' && tranquille) dit('cloue', clouer(next.board.getRole(motif.pin.front)!, next.board.getRole(motif.pin.back)!));
  // attaque utile : cible plus chère que l'attaquant, ou non défendue
  const hit = [...attacksOf(next.board, to).intersect(next.board[foe])]
    .filter((s) => {
      const r = next.board.getRole(s)!;
      return r !== 'king' && (VALUE[r] > VALUE[role] || (attackersTo(next.board, s, foe).isEmpty() && !attacksOf(pos.board, m.from).has(s)));
    })
    .sort((a, b) => VALUE[next.board.getRole(b)!] - VALUE[next.board.getRole(a)!])[0];
  if (hit !== undefined && tranquille && bits[0]?.genre !== 'cloue') dit('attaque', `${attaque} ${v.autre(next.board.getRole(hit)!)} ${sur(hit)}`, { role: next.board.getRole(hit)!, sq: hit });
  const f = squareFile(to);
  const r = squareRank(to);
  if (!bits.length && !cap && role === 'pawn' && isOpening(pos, c.ply) && (f === 3 || f === 4) && (r === 3 || r === 4)) dit('centre', V('take|takes|taken', 'prend|prenait|prends', 'gana|ganaba|ganas') + t(' space in the center', ' de la place au centre', ' espacio en el centro'));
  if (!bits.length && isEndgame(pos) && role === 'king' && centre(to) < centre(m.from)) dit('roi', `${V('bring|brings|brought', 'rapproche|rapprochait|rapproches', 'acerca|acercaba|acercas')} ${v.mien('king')} ${t('closer to the center', 'du centre', 'al centro')}`);
  if (!bits.length && role === 'pawn' && isEndgame(pos) && passe(pos.board, m.from, us)) dit('passe', V('push|pushes|pushed', 'avance|avançait|avances', 'avanza|avanzaba|avanzas') + t(' a passed pawn toward promotion', ' un pion passé vers la promotion', ' un peón pasado hacia la coronación'));
  if (!bits.length && role === 'rook' && pos.board.pawn.intersect(colonne(f)).isEmpty() && squareFile(m.from) !== f) dit('tour', `${V('put|puts|put', 'place|plaçait|places', 'coloca|colocaba|colocas')} ${v.mien('rook')} ${t('on an open file', 'sur une colonne ouverte', 'en una columna abierta')}`);
  if (!bits.length && next.isCheck()) dit('echec', donne + t(' check', ' échec', ' jaque'));
  if (!bits.length && cap) dit('prend', `${prend} ${v.autre(cap.role)} ${sur(cap.sq)}`);
  if (bits.length < 2 && !cap)
    for (const x of idees(pos, next, m.from, to, { mien: (q) => v.mien(q), autre: (q) => v.autre(q), V, tes: t(v.v('your', 'their'), v.v('tes', 'ses'), v.v('tus', 'sus')), sur }))
      if (!bits.length || (bits.length < 2 && ['empeche', 'centre', 'protege'].includes(x.genre) && !bits.some((y) => y.genre === x.genre || y.genre === 'attaque' || (x.cible && y.dit.includes(makeSquare(x.cible.sq)))))) bits.push(x);
  // à défaut, ce que le coup prépare : la suite que Stockfish a en tête
  if (!bits.length && pv.length > 2) {
    const p2 = after(next, moveOf(pv[1]));
    const m2 = moveOf(pv[2]);
    if (p2.isLegal(m2)) {
      const prepare = V('prepare|prepares|prepared', 'prépare|préparait|prépares', 'prepara|preparaba|preparas');
      if (castlingSide(p2, m2)) dit('prepare', prepare + t(' castling', ' le roque', ' el enroque'));
      else if (p2.board.getRole(m2.from) === 'pawn' && !captureOf(p2, m2)) dit('prepare', prepare + t(` the pawn push to ${makeSquare(m2.to)}`, ` l’avancée du pion en ${makeSquare(m2.to)}`, ` el avance del peón a ${makeSquare(m2.to)}`));
    }
  }
  if (bits.length) return { texte: suppose(forme, bits[0].dit + (bits[1] ? ` ${et(bits[1].dit)}` : '')), motif, fort: false, genre: bits[0].genre, cible: bits[0].cible };
  return { texte: '', motif, fort: false, genre: '' };
}
/** « les cavaliers », dans un échange de deux pièces pareilles */
const memes = (r: Role) => t(noms(r), `les ${noms(r)}`, `${accord(r, 'los', 'las')} ${noms(r)}`);

function motifAdverse(v: Voix, next: Chess, reply: string, motif: Motif | undefined): { titre: string; texte: string; tag: Tag; cases: Square[] } | undefined {
  // `reply` est joué par le camp d'en face : ses cibles appartiennent au camp qui s'est trompé
  const c = chip(next, reply);
  const b = after(next, moveOf(reply)).board;
  const mine = v.mover;
  switch (motif?.kind) {
    case 'fourchette': {
      const x = paire(v, mine, b, motif.targets);
      return {
        titre: t('Fork allowed', 'Fourchette permise', 'Ataque doble permitido'), tag: 'fourchette', cases: motif.targets,
        texte: t(`${c} attacks ${x} at the same time. That’s a fork: ${v.v('you', 'they')} can’t save everything.`, `${c} attaque en même temps ${x}. C’est une fourchette : impossible de tout sauver.`, `${c} ataca a la vez ${x}. Es un ataque doble: imposible salvarlo todo.`),
      };
    }
    case 'clouage': {
      const f = b.getRole(motif.pin.front)!;
      const k = b.getRole(motif.pin.back)!;
      const x = v.mien(f), y = v.mien(k), roi = k === 'king';
      return {
        titre: t('Pin allowed', 'Clouage permis', 'Clavada permitida'), tag: 'clouage', cases: [motif.pin.front, motif.pin.back],
        texte: t(
          `${c} pins ${x}: ${roi ? `it’s not allowed to move, with ${y} right behind` : `if it moves, ${y} falls`}.`,
          `${c} cloue ${x} : ${roi ? `${pron(f)} n’a plus le droit de bouger, ${y} est derrière` : `${accord(f, 's’il', 'si elle')} bouge, ${y} tombe`}.`,
          `${c} clava ${x}: ${roi ? `no puede moverse, ${y} está detrás` : `si se mueve, cae ${y}`}.`,
        ),
      };
    }
    case 'enfilade': {
      const f = b.getRole(motif.pin.front)!;
      const x = v.mien(f), y = v.mien(b.getRole(motif.pin.back)!);
      return {
        titre: t('Skewer allowed', 'Enfilade permise', 'Enfilada permitida'), tag: 'enfilade', cases: [motif.pin.front, motif.pin.back],
        texte: t(`${c} attacks ${x}. As soon as it steps aside, ${y} falls behind it.`, `${c} attaque ${x}. Dès qu’${pron(f)} s’écarte, ${y} tombe derrière.`, `${c} ataca ${x}. En cuanto se aparte, cae ${y}, que está detrás.`),
      };
    }
    case 'decouverte': {
      const x = v.autre(b.getRole(motif.slider)!), y = v.mien(b.getRole(motif.target)!);
      return {
        titre: t('Discovered attack', 'Attaque à la découverte', 'Ataque a la descubierta'), tag: 'decouverte', cases: [motif.target],
        texte: t(`${c} clears the line: ${x} suddenly attacks ${y}.`, `${c} dégage la ligne : ${x} attaque soudain ${y}.`, `${c} despeja la línea: de repente, ${x} ataca ${y}.`),
      };
    }
    case 'echec-double': {
      const x = v.mien('king');
      return {
        titre: t('Double check', 'Échec double', 'Jaque doble'), tag: 'decouverte', cases: [],
        texte: t(`${c} gives check with two pieces at once: ${x} has to move.`, `${c} donne échec avec deux pièces à la fois : ${x} est obligé de bouger.`, `${c} da jaque con dos piezas a la vez: ${x} está obligado a moverse.`),
      };
    }
    case 'defenseur': {
      const x = v.mien(b.getRole(motif.victim)!);
      return {
        titre: t('Defender removed', 'Défenseur éliminé', 'Defensor eliminado'), tag: 'defenseur', cases: [motif.victim],
        texte: t(`${c} removes the piece that was protecting ${x} ${sur(motif.victim)}.`, `${c} supprime la pièce qui protégeait ${x} ${sur(motif.victim)}.`, `${c} elimina la pieza que protegía ${x} ${sur(motif.victim)}.`),
      };
    }
    case 'piegee': {
      const r = b.getRole(motif.victim)!;
      const x = `${v.mien(r)} ${sur(motif.victim)}`;
      return {
        titre: t('Trapped piece', 'Pièce piégée', 'Pieza atrapada'), tag: 'piegee', cases: [motif.victim],
        texte: t(`${c} traps ${x}: it has no escape square left.`, `${c} enferme ${x} : ${pron(r)} n’a plus de case de repli.`, `${c} encierra ${x}: ya no tiene casilla de escape.`),
      };
    }
    case 'promotion':
      return {
        titre: t('Pawn promoted', 'Pion promu', 'Peón coronado'), tag: 'promotion', cases: [],
        texte: t(`${c} promotes the pawn: nothing could stop it anymore.`, `${c} transforme le pion : plus rien ne l’arrêtait.`, `${c} corona el peón: ya nada lo detenía.`),
      };
  }
}

const MATE = (l?: EngineLine) => (l && l.mate !== null && l.mate !== undefined ? l.mate : null);

interface Vue {
  pos: Chess;
  next: Chess;
  m: ReturnType<typeof moveOf>;
  to: Square;
  role: Role;
  cap?: Capture;
  best: EngineLine;
  rep?: EngineLine;
  why: But;
  v: Voix;
}
interface Constat {
  tag: Tag;
  titre: string;
  texte: string;
  mal?: Square[];
}

const PRISE = () => t('Hanging piece', 'Pièce en prise', 'Pieza colgada');

/** Rien ne tombe tout de suite : quel principe le coup oublie-t-il ? Chaque constat se vérifie sur l'échiquier. */
function plan(c: Ctx, { pos, next, m, to, role, cap, best, rep, why, v }: Vue): Constat | undefined {
  const us = pos.turn;
  const foe = opposite(us);
  const a = pos.board;
  const b = next.board;
  const bm = moveOf(best.pv[0]);
  const bTo = destOf(pos, bm);
  const bRole = a.getRole(bm.from)!;
  const reply = rep?.pv[0];
  const rm = reply ? moveOf(reply) : undefined;
  const rTo = rm ? destOf(next, rm) : undefined;
  const rRole = rm ? b.getRole(rm.from)! : undefined;
  const rc = reply ? chip(next, reply) : '';
  const apres = rm ? after(next, rm) : undefined;
  const riposte = reply ? purpose({ ...c, fen: fenOf(next), uci: reply, before: c.after, ply: c.ply + 1, prev: { uci: c.uci, capture: cap?.role } }, reply, rep!.pv, rep, 'il') : undefined;
  const { tu } = v;
  const roiDit = v.mien('king');
  const debut = isOpening(pos, c.ply);
  const fin = isEndgame(pos);
  const roi = b.kingOf(us)!;

  const gone = (x: Chess) => x.castles.castlingRights.intersect(x.board[us]).isEmpty();
  if (!gone(pos) && gone(next) && !castlingSide(pos, m) && debut && (!gone(after(pos, bm)) || castlingSide(pos, bm)))
    return { tag: 'roque', titre: t('Castling lost', 'Roque perdu', 'Enroque perdido'), mal: [roi], texte: t(`${cap1(roiDit)} can no longer castle. It’s going to stay in the center, right where the lines open up.`, `${cap1(roiDit)} n’a plus le droit de roquer. Il va rester au centre, là où les lignes s’ouvrent.`, `${cap1(roiDit)} ya no puede enrocar. Se quedará en el centro, justo donde se abren las líneas.`) };
  if (role === 'queen' && debut && apres && !captureOf(next, rm!) && attacksOf(apres.board, rTo!).has(to)) {
    const x = v.mien('queen');
    return { tag: 'dame', titre: t('Queen out too early', 'Dame sortie trop tôt', 'Dama sacada demasiado pronto'), mal: [to], texte: t(`${rc} attacks ${x}. ${v.v('You’ll', 'Your opponent will')} have to move it again: a tempo lost.`, `${rc} attaque ${x}. ${v.v('Tu vas', 'Ton adversaire va')} devoir la bouger encore : un temps de perdu.`, `${rc} ataca ${x}. ${v.v('Tendrás', 'Tu rival tendrá')} que moverla otra vez: un tiempo perdido.`) };
  }
  if (role === 'pawn' && squareFile(roi) !== 4 && Math.abs(squareFile(m.from) - squareFile(roi)) <= 1 && Math.abs(squareRank(m.from) - squareRank(roi)) <= 2 && !fin)
    return { tag: 'abri', titre: t('King’s shelter weakened', 'Abri du roi fragilisé', 'Refugio del rey debilitado'), mal: [roi], texte: t(`${v.v('You push', 'Your opponent pushes')} a pawn that was protecting ${roiDit}. Pawns never move back: the hole is there to stay.`, `${v.v('Tu avances', 'Ton adversaire avance')} un pion qui protégeait ${roiDit}. Un pion ne recule jamais : le trou reste.`, `${v.v('Avanzas', 'Tu rival avanza')} un peón que protegía a ${roiDit}. Un peón nunca retrocede: el hueco se queda.`) };

  // le roi est pris en chasse
  const echecs = (fen: string, pv: string[]) => {
    let q = posOf(fen);
    let n = 0;
    pv.slice(0, 7).forEach((u, i) => {
      if (!q.isLegal(moveOf(u))) return;
      q = after(q, moveOf(u));
      if (i % 2 === 0 && q.isCheck()) n++;
    });
    return n;
  };
  if (!fin && rep) {
    const n = echecs(fenOf(next), rep.pv);
    if (n >= 3) return { tag: 'attaque', titre: t('King on the run', 'Roi pris en chasse', 'Rey perseguido'), mal: [roi], texte: t(`After ${rc}, ${roiDit} never gets a quiet moment: ${num(n)} checks in the moves that follow.`, `Après ${rc}, ${roiDit} n’a plus un moment de calme : ${num(n)} échecs dans les coups qui suivent.`, `Tras ${rc}, ${roiDit} no tiene ni un respiro: ${num(n).replace('una', 'un')} jaques en las jugadas siguientes.`) };
    const k = echecs(c.fen, best.pv);
    if (k >= 3 && !next.isCheck() && winPct(best) >= 60) {
      const x = cap1(v.autre('king'));
      return { tag: 'attaque', titre: t('Attack abandoned', 'Attaque abandonnée', 'Ataque abandonado'), mal: [b.kingOf(foe)!], texte: t(`${x} was within reach: the right line gave ${num(k)} checks and left ${v.v('them', 'you')} no time to breathe.`, `${x} était à portée : la bonne suite donnait ${num(k)} échecs et ne ${v.v('lui', 'te')} laissait pas le temps de souffler.`, `${x} estaba a tiro: la buena continuación daba ${num(k)} jaques y no ${v.v('le', 'te')} dejaba respirar.`) };
    }
  }

  // la réponse adverse s'en prend à une pièce précise
  if (riposte?.genre === 'cloue') {
    const mo = motifAdverse(v, next, reply!, riposte.motif);
    if (mo) return { tag: 'clouage', titre: mo.titre, texte: mo.texte, mal: mo.cases };
  }
  if (apres && role !== 'king' && !next.isCheck() && attacksOf(apres.board, rTo!).has(to) && (VALUE[rRole!] < VALUE[role] || attackersTo(b, to, us).isEmpty()) && prenable(withTurn(apres, foe), to) > 0) {
    const x = `${v.mien(role)} ${sur(to)}`;
    if (role === 'pawn') return { tag: 'structure', titre: t('Overextended pawn', 'Pion trop avancé', 'Peón demasiado avanzado'), mal: [to], texte: t(`${rc} attacks ${x}, which now needs defending.`, `${rc} attaque ${x}, qu’il va falloir défendre.`, `${rc} ataca ${x}, y ahora habrá que defenderlo.`) };
    return { tag: 'activite', titre: t('Misplaced piece', 'Pièce mal placée', 'Pieza mal colocada'), mal: [to], texte: t(`${rc} attacks ${x} right away: ${v.v('you’ll', 'they’ll')} have to move it again.`, `${rc} attaque aussitôt ${x} : ${v.v('tu vas', 'il va')} devoir ${accord(role, 'le', 'la')} déplacer encore.`, `${rc} ataca enseguida ${x}: ${v.v('tendrás', 'tendrá')} que ${accord(role, 'moverlo', 'moverla')} otra vez.`) };
  }

  // pions : doublés, passés
  const DOUBLES = () => t('Doubled pawns', 'Pions doublés', 'Peones doblados');
  let plusTard = next;
  for (const u of rep?.pv.slice(0, 4) ?? []) if (plusTard.isLegal(moveOf(u))) plusTard = after(plusTard, moveOf(u));
  if (doubles(b, us) > doubles(a, us) && doubles(plusTard.board, us) > doubles(a, us)) {
    const col = 'abcdefgh'[squareFile(to)];
    return { tag: 'structure', titre: DOUBLES(), mal: [to], texte: t(`${v.v('Your', 'Their')} pawns end up doubled on the ${col}-file: they get in each other’s way and can’t defend one another.`, `${v.v('Tes', 'Ses')} pions se retrouvent doublés sur la colonne ${col} : ils se gênent et ne se défendent plus entre eux.`, `${v.v('Tus', 'Sus')} peones quedan doblados en la columna ${col}: se estorban y ya no se defienden entre sí.`) };
  }
  if (apres && rep!.pv[1] && captureOf(next, rm!) && role !== 'pawn') {
    const m3 = moveOf(rep!.pv[1]);
    if (apres.isLegal(m3) && m3.to === rTo && apres.board.getRole(m3.from) === 'pawn' && doubles(after(apres, m3).board, us) > doubles(b, us))
      return { tag: 'structure', titre: DOUBLES(), mal: [rTo!], texte: t(`After ${rc}, ${v.v('you have', 'they have')} to recapture with a pawn, and ${v.v('your', 'their')} pawns end up doubled.`, `Après ${rc}, ${v.v('tu dois', 'il doit')} reprendre avec un pion et ${v.v('tes', 'ses')} pions se retrouvent doublés.`, `Tras ${rc}, ${v.v('tienes', 'tiene')} que recapturar con un peón y ${v.v('tus', 'sus')} peones quedan doblados.`) };
  }
  if (rm && rRole === 'pawn' && !captureOf(next, rm) && passe(b, rm.from, foe) && rangee(rm.from, foe) >= 3)
    return { tag: 'promotion', titre: t('Passed pawn on the loose', 'Pion passé en liberté', 'Peón pasado en libertad'), mal: [rm.from], texte: t(`${rc}: this passed pawn moves up, and none of ${v.v('your', 'their')} pawns can stop it anymore.`, `${rc} : ce pion passé avance, et aucun de ${v.v('tes', 'ses')} pions ne peut plus l’arrêter.`, `${rc}: este peón pasado avanza y ya ninguno de ${v.v('tus', 'sus')} peones puede pararlo.`) };
  if (bRole === 'pawn' && role !== 'pawn' && passe(a, bm.from, us) && rangee(bm.from, us) >= 3)
    return { tag: 'passe', titre: t('Idle passed pawn', 'Pion passé au repos', 'Peón pasado inactivo'), texte: t(`${cap1(v.mien('pawn'))} ${sur(bm.from)} is passed: no pawn can stop it anymore. It was the one to push.`, `${cap1(v.mien('pawn'))} ${sur(bm.from)} est passé : plus aucun pion ne peut l’arrêter. C’était à lui d’avancer.`, `${cap1(v.mien('pawn'))} ${sur(bm.from)} está pasado: ya ningún peón puede pararlo. Le tocaba avanzar.`) };

  // échanges
  if (cap && VALUE[role] >= 3 && VALUE[cap.role] === VALUE[role] && rTo === to && captureOf(next, rm!)) {
    const quoi = cap.role === role ? memes(role) : `${v.mien(role)} ${t('for', 'contre', 'por')} ${v.autre(cap.role)}`;
    if (ecart(a, us) <= -2) return { tag: 'echange', titre: t('A trade that hurts', 'Échange qui l’arrange', 'Un cambio que no conviene'), texte: t(`${v.v('You’re down in material and trade', 'Your opponent is down in material and trades')} ${quoi}. The fewer pieces are left, the more that deficit hurts.`, `${v.v('Tu as du matériel en moins et échanges', 'Ton adversaire a du matériel en moins et échange')} ${quoi}. Moins il reste de pièces, plus ce retard pèse.`, `${v.v('Tienes material de menos y cambias', 'Tu rival tiene material de menos y cambia')} ${quoi}. Cuantas menos piezas quedan, más pesa esa desventaja.`) };
    const x = portee(a, m.from);
    const y = portee(a, cap.sq);
    if (x >= y + 4) return { tag: 'echange', titre: t('Bad trade', 'Mauvais échange', 'Mal cambio'), texte: t(`${cap1(v.mien(role))} controlled ${x} squares, ${v.autre(cap.role)} ${y}: ${v.v('you give', 'they give')} up an active piece for a less active one.`, `${cap1(v.mien(role))} contrôlait ${x} cases, ${v.autre(cap.role)} ${y} : ${v.v('tu donnes', 'il donne')} une pièce active contre une pièce qui l’était moins.`, `${cap1(v.mien(role))} controlaba ${x} casillas y ${v.autre(cap.role)}, ${y}: ${v.v('entregas', 'entrega')} una pieza activa por otra que lo era menos.`) };
    if (why.genre !== 'echange') return { tag: 'echange', titre: t('Hasty trade', 'Échange trop rapide', 'Cambio precipitado'), texte: t(`Nothing forced ${v.v('you', 'them')} to trade ${quoi}. ${rc} recaptures, and ${tu ? 'your opponent comes' : 'you come'} out better.`, `Rien n’obligeait à échanger ${quoi}. ${rc} reprend, et c’est ${tu ? 'ton adversaire qui en profite' : 'tu qui en profites'}.`.replace('c’est tu', 'c’est toi'), `Nada obligaba a cambiar ${quoi}. ${rc} recaptura, y ${tu ? 'sale ganando tu rival' : 'sales ganando tú'}.`) };
  }
  if (why.genre === 'echange' && VALUE[bRole] >= 3 && ecart(a, us) >= 2)
    return { tag: 'echange', titre: t('Trade declined', 'Échange refusé', 'Cambio rechazado'), texte: t(`When you’re ahead in material, every trade brings the win closer. ${v.v('You keep the pieces on, and your opponent keeps', 'Your opponent keeps the pieces on, and you keep')} some chances.`, `Avec du matériel en plus, chaque échange rapproche de la victoire. ${v.v('Tu gardes les pièces, et ton adversaire garde', 'Ton adversaire garde les pièces, et tu gardes')} des chances.`, `Con material de más, cada cambio acerca la victoria. ${v.v('Conservas las piezas, y tu rival conserva', 'Tu rival conserva las piezas, y tú conservas')} opciones.`) };

  // une case que plus aucun pion ne défend
  if (apres && !fin && !captureOf(next, rm!) && rep!.pv[1]?.slice(2, 4) !== makeSquare(rTo!) && (rRole === 'knight' || rRole === 'bishop') && rangee(rTo!, us) >= 2 && rangee(rTo!, us) <= 4 && trou(b, rTo!, us) && attackersTo(apres.board, rTo!, foe).intersect(apres.board.pawn).nonEmpty()) {
    const cree = role === 'pawn' && !trou(a, rTo!, us);
    const ou = makeSquare(rTo!);
    const x = v.autre(rRole);
    return { tag: 'case', titre: t('Outpost given away', 'Avant-poste offert', 'Puesto avanzado regalado'), mal: [rTo!], texte: t(`${cree ? `This pawn no longer guards ${ou}. ${rc} plants ${x} there` : `${rc} plants ${x} on ${ou}`}, and no pawn will be able to chase it away.`, `${cree ? `Ce pion ne garde plus ${ou}. ${rc} y installe ${x}` : `${rc} installe ${x} en ${ou}`}, et aucun pion ne pourra le chasser.`, `${cree ? `Este peón ya no controla ${ou}. ${rc} instala allí ${x}` : `${rc} instala ${x} en ${ou}`}, y ningún peón podrá echarlo.`) };
  }

  // roi
  if (fin && bRole === 'king' && !pos.isCheck() && ['roi', ''].includes(why.genre)) {
    if (role === 'king') return { tag: 'roi', titre: t('King on the wrong side', 'Roi du mauvais côté', 'Rey en el lado equivocado'), mal: [to], texte: t(`In the endgame, a single square changes everything: ${roiDit} belonged on ${makeSquare(bTo)}, not on ${makeSquare(to)}.`, `En finale, une seule case change tout : ${roiDit} devait aller en ${makeSquare(bTo)}, pas en ${makeSquare(to)}.`, `En el final, una sola casilla lo cambia todo: ${roiDit} debía ir a ${makeSquare(bTo)}, no a ${makeSquare(to)}.`) };
    return { tag: 'roi', titre: t('King left out', 'Roi laissé de côté', 'Rey olvidado'), mal: [roi], texte: t('In the endgame, the king becomes an attacking piece. It was the king’s turn to move.', 'En finale, le roi devient une pièce d’attaque. C’était à lui de jouer.', 'En el final, el rey se convierte en una pieza de ataque. Le tocaba moverse a él.') };
  }
  if (role === 'king' && !pos.isCheck() && !castlingSide(pos, m)) {
    if (fin && centre(to) > centre(m.from)) return { tag: 'roi', titre: t('King drifting away', 'Roi qui s’éloigne', 'Rey que se aleja'), mal: [to], texte: t(`${cap1(roiDit)} leaves the center, exactly where it’s most useful in the endgame.`, `${cap1(roiDit)} quitte le centre alors qu’en finale, c’est là qu’il est le plus utile.`, `${cap1(roiDit)} deja el centro, justo donde es más útil en el final.`) };
    if (!fin) return { tag: 'initiative', titre: t('Needless king move', 'Coup de roi inutile', 'Jugada de rey innecesaria'), mal: [to], texte: t(`${cap1(roiDit)} wasn’t in check: this move could have been used elsewhere.`, `${cap1(roiDit)} n’était pas en échec : ce coup pouvait servir ailleurs.`, `${cap1(roiDit)} no estaba en jaque: esta jugada podía servir para otra cosa.`) };
  }

  // ouverture
  if (why.genre === 'roque') return { tag: 'roque', titre: t('Castling delayed', 'Roque repoussé', 'Enroque aplazado'), mal: [roi], texte: t(`${cap1(roiDit)} is still in the center, and castling was possible right away.`, `${cap1(roiDit)} est encore au centre, et le roque était possible tout de suite.`, `${cap1(roiDit)} sigue en el centro, y ya se podía enrocar.`) };
  const RETARD = () => t('Slow development', 'Développement en retard', 'Desarrollo atrasado');
  const asleep = homeMinors(pos, us);
  if (debut && asleep >= 2) {
    const again = c.moved.has(m.from) && role !== 'pawn';
    const flank = role === 'pawn' && [0, 1, 6, 7].includes(squareFile(m.from));
    if (again || flank)
      return {
        tag: 'developpement', titre: RETARD(),
        texte: t(
          `${again ? `${v.v('You move', 'Your opponent moves')} ${v.mien(role)} again` : `This flank pawn doesn’t help ${v.v('your', 'their')} pieces get out`} while ${num(asleep)} pieces are still asleep on their starting squares.`,
          `${again ? `${v.v('Tu rejoues', 'Ton adversaire rejoue')} ${v.mien(role)}` : `Ce pion de côté n’aide pas ${v.v('tes', 'ses')} pièces à sortir`} alors que ${num(asleep)} pièces dorment encore sur leur case de départ.`,
          `${again ? `${v.v('Vuelves', 'Tu rival vuelve')} a mover ${v.mien(role)}` : `Este peón de flanco no ayuda a sacar ${v.v('tus', 'sus')} piezas`} mientras ${num(asleep)} piezas siguen dormidas en su casilla inicial.`,
        ),
      };
  }
  if (why.genre === 'developpe' && !(debut && homeMinors(next, us) < asleep)) return { tag: 'developpement', titre: RETARD(), mal: [bm.from], texte: t(`${cap1(v.mien(bRole))} is still asleep on ${makeSquare(bm.from)}, its starting square.`, `${cap1(v.mien(bRole))} dort encore en ${makeSquare(bm.from)}, sur sa case de départ.`, `${cap1(v.mien(bRole))} sigue ${accord(bRole, 'dormido', 'dormida')} en ${makeSquare(bm.from)}, su casilla inicial.`) };
  if (why.genre === 'centre' && centre(to) > 1)
    return {
      tag: 'centre', titre: t('Center neglected', 'Centre délaissé', 'Centro descuidado'),
      texte: riposte?.genre === 'centre'
        ? t(`${rc} settles in the center, where ${v.v('you', 'they')} could have taken space.`, `${rc} s’installe au centre, là où ${v.v('tu pouvais', 'il pouvait')} prendre la place.`, `${rc} se instala en el centro, donde ${v.v('podías', 'podía')} ganar espacio.`)
        : t('The fight is in the center, and this move takes no part in it.', 'La lutte se joue au centre, et ce coup n’y participe pas.', 'La lucha está en el centro, y esta jugada no participa en ella.'),
    };

  // activité des pièces
  if (riposte?.genre === 'tour' && !pos.isCheck()) return { tag: 'activite', titre: t('File given up', 'Colonne abandonnée', 'Columna abandonada'), mal: [rTo!], texte: t(`${rc} ${riposte.texte}. ${v.v('You leave them', 'Your opponent leaves you')} a clear path.`, `${rc} ${riposte.texte}. ${v.v('Tu lui laisses', 'Ton adversaire te laisse')} la voie libre.`, `${rc} ${riposte.texte}. ${v.v('Le dejas', 'Tu rival te deja')} vía libre.`) };
  if (why.genre === 'tour' && role !== 'rook') return { tag: 'activite', titre: t('Idle rook', 'Tour au repos', 'Torre inactiva'), mal: [bm.from], texte: t(`${cap1(v.mien('rook'))} ${sur(bm.from)} isn’t doing anything yet, and a file was waiting for it.`, `${cap1(v.mien('rook'))} ${sur(bm.from)} ne sert pas encore, alors qu’une colonne l’attendait.`, `${cap1(v.mien('rook'))} ${sur(bm.from)} todavía no participa, y una columna la esperaba.`) };
  if (role !== 'pawn' && role !== 'king') {
    const x = portee(a, m.from);
    const y = portee(b, to);
    if (x >= y + 3) return { tag: 'activite', titre: t('Less active piece', 'Pièce moins active', 'Pieza menos activa'), mal: [to], texte: t(`${cap1(v.mien(role))} controlled ${x} squares from ${makeSquare(m.from)}. On ${makeSquare(to)}, it only controls ${y}.`, `${cap1(v.mien(role))} contrôlait ${x} cases en ${makeSquare(m.from)}. En ${makeSquare(to)}, ${pron(role)} n’en contrôle plus que ${y}.`, `${cap1(v.mien(role))} controlaba ${x} casillas en ${makeSquare(m.from)}. En ${makeSquare(to)} solo controla ${y}.`) };
  }
  if (next.isCheck() && reply) return { tag: 'initiative', titre: t('Check with no follow-up', 'Échec sans suite', 'Jaque sin continuación'), texte: t(`${rc} answers the check, and ${v.v('your', 'their')} attack ends there. A check is only useful if it achieves something.`, `${rc} pare l’échec, et ${v.v('ton', 'son')} attaque s’arrête là. Un échec n’est utile que s’il apporte quelque chose.`, `${rc} para el jaque, y ${v.v('tu', 'su')} ataque se acaba ahí. Un jaque solo sirve si aporta algo.`) };
  if (riposte?.genre === 'gain' && captureOf(next, rm!) && ledger(fenOf(next), rep!.pv).net > 0) {
    const pris = captureOf(next, rm!)!;
    return { tag: 'en-prise', titre: pris.role === 'pawn' ? t('Pawn left hanging', 'Pion laissé en prise', 'Peón colgado') : PRISE(), texte: `${rc} ${riposte.texte}.`, mal: [pris.sq] };
  }
  if (why.genre === 'attaque' && why.cible) {
    const x = `${cap1(v.autre(why.cible.role))} ${sur(why.cible.sq)}`;
    return { tag: 'initiative', titre: t('Missed pressure', 'Pression oubliée', 'Presión olvidada'), texte: t(`${x} could have been attacked, and ${tu ? 'your opponent' : 'you'} would have had to deal with the threat.`, `${x} pouvait être ${accord(why.cible.role, 'attaqué', 'attaquée')}, et ${tu ? 'ton adversaire aurait' : 'tu aurais'} dû répondre à la menace.`, `${x} podía ser ${accord(why.cible.role, 'atacado', 'atacada')}, y ${tu ? 'tu rival habría' : 'tú habrías'} tenido que responder a la amenaza.`) };
  }
  if (why.genre === 'protege' && !why.fort && why.cible) return { tag: 'calcul', titre: t('Missing support', 'Soutien oublié', 'Apoyo olvidado'), mal: [why.cible.sq], texte: t(`${cap1(v.mien(why.cible.role))} ${sur(why.cible.sq)} is a target: one more defender wouldn’t have hurt.`, `${cap1(v.mien(why.cible.role))} ${sur(why.cible.sq)} est dans le viseur : un défenseur de plus n’était pas de trop.`, `${cap1(v.mien(why.cible.role))} ${sur(why.cible.sq)} está en el punto de mira: un defensor más no estaba de sobra.`) };
  if (why.genre === 'activite' && bRole !== 'pawn') return { tag: 'activite', titre: t('Piece to improve', 'Pièce à améliorer', 'Pieza por mejorar'), mal: [bm.from], texte: t(`${cap1(v.mien(bRole))} ${sur(bm.from)} could have found a better square.`, `${cap1(v.mien(bRole))} ${sur(bm.from)} pouvait trouver une meilleure case.`, `${cap1(v.mien(bRole))} ${sur(bm.from)} podía encontrar una casilla mejor.`) };
  if (why.genre === 'activite') return { tag: 'activite', titre: t('Locked-in bishop', 'Fou enfermé', 'Alfil encerrado'), texte: t(`${cap1(v.mien('bishop'))} is still stuck behind its own pawns: one pawn move was enough to open the door.`, `${cap1(v.mien('bishop'))} reste coincé derrière ses propres pions : un coup de pion suffisait à lui ouvrir la porte.`, `${cap1(v.mien('bishop'))} sigue atrapado tras sus propios peones: bastaba una jugada de peón para abrirle la puerta.`) };
  if (why.genre === 'empeche' && why.cible) return { tag: 'calcul', titre: t('Unexpected visitor', 'Visite non prévue', 'Visita inesperada'), mal: [why.cible.sq], texte: t(`${cap1(v.autre(why.cible.role))} can now come to ${makeSquare(why.cible.sq)}, and this move does nothing about it.`, `${cap1(v.autre(why.cible.role))} peut maintenant venir en ${makeSquare(why.cible.sq)}, et ce coup n’y fait rien.`, `${cap1(v.autre(why.cible.role))} puede venir ahora a ${makeSquare(why.cible.sq)}, y esta jugada no lo impide.`) };
  return undefined;
}

const IGNOREE = () => t('Threat ignored', 'Menace ignorée', 'Amenaza ignorada');
const PROMO = () => t('Missed promotion', 'Promotion manquée', 'Coronación desaprovechada');

/** Explique pourquoi un coup est mauvais, et ce qu'il fallait voir. */
export function explainBad(c: Ctx): Note {
  const pos = posOf(c.fen);
  const m = moveOf(c.uci);
  const us = pos.turn;
  const v = new Voix(c.me, us);
  const next = after(pos, m);
  const to = destOf(pos, m);
  const role = pos.board.getRole(m.from)!;
  const cap = captureOf(pos, m);
  const best = c.before[0];
  const rep = c.after[0];
  const reply = rep?.pv[0];
  const bestUci = best.pv[0];
  const note: Note = { titre: '', texte: '', cases: [], fleches: [], correct: best.pv.slice(0, 7), punition: rep?.pv.slice(0, 7) };
  const mal = (...s: Square[]) => s.forEach((q) => note.cases.push({ sq: makeSquare(q), ton: 'mal' }));
  if (reply) note.fleches.push({ from: reply.slice(0, 2), to: reply.slice(2, 4), ton: 'mal' });

  // ce qu'il fallait jouer
  const why = purpose(c, bestUci, best.pv, best, 'passe');
  const wb = winPct(best);
  const wa = 100 - winPct(rep);
  note.mieux = `${chip(pos, bestUci)} ${why.texte || (wb < 35 ? t('would have limited the damage', 'limitait la casse', 'limitaba los daños') : t(`would have kept ${v.v('your', 'their')} chances intact`, `gardait ${v.v('tes', 'ses')} chances intactes`, `mantenía intactas ${v.v('tus', 'sus')} opciones`))}.`;

  const mateFor = MATE(best);
  const mateAgainst = MATE(rep);
  let here: Ledger = ledger(c.fen, [c.uci, ...(rep?.pv ?? [])]);
  let ideal: Ledger = ledger(c.fen, best.pv);
  // grosse chute sans perte visible : la raison est plus loin dans la suite
  if (wb - wa >= 15 && here.net > -2 && ideal.net < 2) {
    const loin = ledger(c.fen, [c.uci, ...(rep?.pv ?? [])], 15);
    const mieux = ledger(c.fen, best.pv, 15);
    if (loin.net <= -2 && loin.firstLoss && loin.net < mieux.net) (here = loin), (ideal = mieux);
  }

  // 1. on se fait mater
  if (mateAgainst !== null && mateAgainst > 0 && reply && !(MATE(best) !== null && MATE(best)! < 0)) {
    const mot = motifOf(next, moveOf(reply));
    const couloir = mot?.kind === 'mat' && mot.couloir;
    note.tag = couloir ? 'couloir' : 'mat-permis';
    note.titre = t(`Mate in ${mateAgainst} allowed`, `Mat en ${mateAgainst} permis`, `Mate en ${mateAgainst} permitido`);
    const x = chip(next, reply), roi = cap1(v.mien('king'));
    note.texte =
      mateAgainst === 1
        ? t(`${v.v('You allow', 'Your opponent allows')} ${x}: immediate checkmate.`, `${v.v('Tu laisses', 'Ton adversaire te laisse')} ${x} : échec et mat immédiat.`, `${v.v('Permites', 'Tu rival te permite')} ${x}: jaque mate inmediato.`) + (couloir ? ' ' + t(`${roi} is locked in behind its own pawns.`, `${roi} est enfermé derrière ses propres pions.`, `${roi} está encerrado tras sus propios peones.`) : '')
        : t(`${v.v('Your opponent now has', 'You now have')} a forced mate in ${mateAgainst}, starting with ${x}.`, `${v.v('Ton adversaire a', 'Tu as')} maintenant un mat forcé en ${mateAgainst} coups, à commencer par ${x}.`, `${v.v('Tu rival tiene', 'Tienes')} ahora un mate forzado en ${mateAgainst}, empezando por ${x}.`);
    mal(next.board.kingOf(us)!);
    return note;
  }

  const cpOf = (l?: EngineLine) => (!l ? 0 : l.mate !== null ? (l.mate > 0 ? 1500 : -1500) : l.cp ?? 0);
  const cpLoss = cpOf(best) + cpOf(rep);
  const material = (here.net <= -2 || (here.net <= -1 && cpLoss >= 80)) && here.net < ideal.net;
  let main = '';

  // 2. on perd du matériel
  if (material && reply && here.firstLoss) {
    const { cap: lost, index, by } = here.firstLoss;
    const perte = butin(here.lost, here.won);
    const rchip = chip(next, reply);
    const perd = t(`${v.v('you lose', 'they lose')} ${perte}`, `${v.v('tu perds', 'il perd')} ${perte}`, `${v.v('pierdes', 'pierde')} ${perte}`);
    const Perd = t(`${v.v('You lose', 'Your opponent loses')} ${perte}`, `${v.v('Tu perds', 'Ton adversaire perd')} ${perte}`, `${v.v('Pierdes', 'Tu rival pierde')} ${perte}`);
    // une pièce prise plus tard est désignée là où elle se trouve maintenant
    let vic = lost.sq;
    const ligne = [c.uci, ...rep.pv];
    if (index > 1) for (let k = index - 1; k > 0; k--) if (moveOf(ligne[k]).to === vic) vic = moveOf(ligne[k]).from;
    if (index === 1) {
      const attacker = next.board.getRole(by)!;
      const wasHanging = hanging(pos, us).find((h) => h.sq === vic);
      const guard = attacksOf(pos.board, m.from).has(vic) && pos.board.getColor(vic) === us;
      const guardNow = attacksOf(next.board, to).has(vic);
      mal(vic);
      if (vic === to) {
        const defended = attackersTo(next.board, to, us).nonEmpty();
        note.tag = 'en-prise';
        if (cap) {
          note.titre = t('Costly capture', 'Prise trop chère', 'Captura demasiado cara');
          main = t(`${v.v('You take', 'Your opponent takes')} ${v.autre(cap.role)} ${sur(to)}, but ${rchip} recaptures: ${perd}.`, `${v.v('Tu prends', 'Ton adversaire prend')} ${v.autre(cap.role)} ${sur(to)}, mais ${rchip} reprend : ${perd}.`, `${v.v('Capturas', 'Tu rival captura')} ${v.autre(cap.role)} ${sur(to)}, pero ${rchip} recaptura: ${perd}.`);
        } else {
          note.titre = role === 'pawn' ? t('Pawn given away', 'Pion donné', 'Peón regalado') : t('Piece placed en prise', 'Pièce posée en prise', 'Pieza dejada en el aire');
          const x = `${v.mien(role)} ${sur(to)}`, y = v.autre(attacker);
          main =
            t(`${v.v('You put', 'Your opponent puts')} ${x}, within reach of ${y}.`, `${v.v('Tu poses', 'Ton adversaire pose')} ${x}, sous le feu ${fem(attacker) || !v.tu ? 'de ' + y : 'du ' + y.slice(3)}.`, `${v.v('Colocas', 'Tu rival coloca')} ${x}, al alcance ${del(y)}.`) + ' ' +
            (defended
              ? t(`It’s defended, but the exchange costs ${perte}.`, `${cap1(pron(role))} est ${accord(role, 'défendu', 'défendue')}, mais l’échange coûte ${perte}.`, `Está ${accord(role, 'defendido', 'defendida')}, pero el cambio cuesta ${perte}.`)
              : t('Nothing defends it.', `Personne ne ${accord(role, 'le', 'la')} défend.`, `Nadie ${accord(role, 'lo', 'la')} defiende.`));
        }
      } else if (guard && !guardNow && (!wasHanging || wasHanging.gain < VALUE[lost.role])) {
        note.tag = 'defenseur';
        note.titre = t('Defender gone', 'Défenseur parti', 'Defensor ausente');
        const x = cap1(v.mien(role)), y = `${v.mien(lost.role)} ${sur(vic)}`;
        main = t(`${x} was guarding ${y}. It leaves, and ${rchip} takes it.`, `${x} gardait ${y}. ${cap1(pron(role))} s’en va, et ${rchip} ${accord(lost.role, 'le', 'la')} prend.`, `${x} defendía ${y}. Se va, y ${rchip} ${accord(lost.role, 'lo', 'la')} captura.`);
      } else if (wasHanging) {
        note.tag = 'menace';
        note.titre = IGNOREE();
        const x = `${cap1(v.mien(lost.role))} ${sur(vic)}`;
        main = t(`${x} was already under attack before this move. ${v.v('You play', 'Your opponent plays')} elsewhere, and ${rchip} picks it up.`, `${x} était déjà ${accord(lost.role, 'attaqué', 'attaquée')} avant ce coup. ${v.v('Tu joues', 'Ton adversaire joue')} ailleurs, et ${rchip} ${accord(lost.role, 'le', 'la')} ramasse.`, `${x} ya estaba ${accord(lost.role, 'atacado', 'atacada')} antes de esta jugada. ${v.v('Juegas', 'Tu rival juega')} en otra parte, y ${rchip} se ${accord(lost.role, 'lo', 'la')} lleva.`);
      } else if (opensLine(pos, m.from, by, vic)) {
        note.tag = 'ligne';
        note.titre = t('Line opened', 'Ligne ouverte', 'Línea abierta');
        const x = v.mien(role), y = `${v.mien(lost.role)} ${sur(vic)}`;
        main = t(`By leaving ${makeSquare(m.from)}, ${x} opens the line: ${rchip} takes ${y}.`, `En quittant ${makeSquare(m.from)}, ${x} ouvre la ligne : ${rchip} prend ${y}.`, `Al dejar ${makeSquare(m.from)}, ${x} abre la línea: ${rchip} captura ${y}.`);
      } else {
        note.tag = 'en-prise';
        note.titre = lost.role === 'pawn' ? t('Hanging pawn', 'Pion en prise', 'Peón colgado') : PRISE();
        const seule = attackersTo(next.board, vic, us).isEmpty();
        main = `${rchip} ${t('takes', 'prend', 'captura')} ${v.mien(lost.role)} ${sur(vic)}${seule ? t(', which nothing defends', ', que personne ne défend', ', que nadie defiende') : ''}.`;
      }
      const [a] = net(here.lost, here.won);
      if (!(a.length === 1 && a[0] === lost.role && !net(here.lost, here.won)[1].length) && !main.includes(perte)) main += ` ${t('In the end,', 'Au bout du compte,', 'Al final,')} ${perd}.`;
    } else {
      const mo = motifAdverse(v, next, reply, motifOf(next, moveOf(reply)));
      const threats = hanging(after(next, moveOf(reply)), us);
      if (mo) {
        note.titre = mo.titre;
        note.tag = mo.tag;
        mal(...mo.cases);
        main = `${mo.texte} ${Perd}.`;
      } else if (threats.length >= 2) {
        note.titre = t('Two threats at once', 'Deux menaces à la fois', 'Dos amenazas a la vez');
        note.tag = 'calcul';
        mal(...threats.map((h) => h.sq));
        const [x, y] = threats;
        const p = `${v.mien(x.role)} ${sur(x.sq)}`, q = `${v.mien(y.role)} ${sur(y.sq)}`, f = fem(x.role) && fem(y.role);
        main = t(`After ${rchip}, ${p} and ${q} are attacked at the same time. ${v.v('You', 'Your opponent')} can’t save everything: ${perd}.`, `Après ${rchip}, ${p} et ${q} sont ${f ? 'attaquées' : 'attaqués'} en même temps. ${v.v('Tu ne peux', 'Ton adversaire ne peut')} pas tout sauver : ${perd}.`, `Tras ${rchip}, ${p} y ${q} están ${f ? 'atacadas' : 'atacados'} a la vez. ${v.v('No puedes', 'Tu rival no puede')} salvarlo todo: ${perd}.`);
      } else {
        const [x, y] = net(here.lost, here.won);
        const loin = (index - 1) / 2;
        const quand = loin === 1 ? t('on the next move', 'au coup suivant', 'en la jugada siguiente') : t(`${num(loin)} moves later`, `${num(loin)} coups plus tard`, `${num(loin)} jugadas después`);
        note.titre = here.subie ? t('Enemy pawn queens', 'Pion adverse à dame', 'El peón rival corona') : loin === 1 ? t('Threat not seen', 'Menace non vue', 'Amenaza no vista') : t('Delayed loss', 'Perte à retardement', 'Pérdida aplazada');
        note.tag = here.subie ? 'promotion' : 'calcul';
        mal(vic);
        const p = `${v.mien(lost.role)} ${sur(vic)}`;
        if (here.subie) main = t(`After ${rchip}, nothing can stop ${v.v('their pawn', 'your pawn')} anymore: it goes all the way to promotion.`, `Après ${rchip}, plus rien n’arrête ${v.v('le pion adverse', 'ton pion')} : il va jusqu’à la promotion.`, `Tras ${rchip}, ya nada detiene ${v.v('el peón rival', 'tu peón')}: llega hasta la coronación.`);
        else if (x.length === 1 && !y.length && x[0] === lost.role) main = t(`After ${rchip}, ${p} can’t hold: it falls ${quand}.`, `Après ${rchip}, ${p} ne tient plus : ${pron(lost.role)} tombe ${quand}.`, `Tras ${rchip}, ${p} ya no se sostiene: cae ${quand}.`);
        else main = t(`${rchip} starts a line that goes wrong: ${perd} along the way.`, `${rchip} lance une suite qui tourne mal : ${v.v('tu y perds', 'il y perd')} ${perte}.`, `${rchip} inicia una secuencia que acaba mal: ${perd} por el camino.`);
      }
    }
  }

  // 3. on rate un mat
  if (mateFor !== null && mateFor > 0) {
    note.tag = 'mat-rate';
    note.titre = t(`Mate in ${mateFor} missed`, `Mat en ${mateFor} manqué`, `Mate en ${mateFor} desaprovechado`);
    note.texte = t(`${v.v('You had', 'Your opponent had')} ${mateFor === 1 ? 'mate in one' : `a forced mate in ${mateFor}`}.`, `${v.v('Tu avais', 'Ton adversaire avait')} un mat ${mateFor === 1 ? 'en un seul coup' : `forcé en ${mateFor} coups`}.`, `${v.v('Tenías', 'Tu rival tenía')} ${mateFor === 1 ? 'mate en una' : `un mate forzado en ${mateFor}`}.`) + (main ? ' ' + main : '');
    return note;
  }
  if (main) {
    note.texte = main;
    const evite: Partial<Record<Tag, string>> = {
      fourchette: t('the fork', 'la fourchette', 'el ataque doble'), clouage: t('the pin', 'le clouage', 'la clavada'), enfilade: t('the skewer', 'l’enfilade', 'la enfilada'),
      decouverte: t('the discovered attack', 'l’attaque à la découverte', 'el ataque a la descubierta'), piegee: t('the trap', 'le piège', 'la trampa'), calcul: t('this loss', 'cette perte', 'esta pérdida'),
    };
    if (note.tag && evite[note.tag] && !why.fort) {
      const seul = !why.texte || why.texte.includes(':');
      const verbe = ideal.net < 0 && note.tag === 'calcul' ? t('limited', 'limitait', 'limitaba') : t('avoided', 'évitait', 'evitaba');
      note.mieux = `${chip(pos, bestUci)} ${seul ? suppose('passe', verbe) : `${why.texte}${t(', and', ', et', ', y')} ${verbe}`} ${evite[note.tag]}.`;
    }
    return note;
  }

  const pose = ({ tag, titre, texte, mal: q }: Constat): Note => {
    if (q) mal(...q);
    return Object.assign(note, { tag, titre, texte });
  };
  const bm = moveOf(bestUci);
  const bRole = pos.board.getRole(bm.from)!;
  const venait = c.faute ? `[[${c.faute.san}|${c.faute.uci}|${c.faute.ply}]] ${t(`was a mistake ${v.v('by your opponent', 'of yours')}`, `était une faute ${v.v('de ton adversaire', 'de ta part')}`, `fue un error ${v.v('de tu rival', 'tuyo')}`)}` : '';

  // 4. une reprise, une pièce attaquée ou un gain laissés de côté
  if (c.prev?.capture && moveOf(c.prev.uci).to === bm.to && captureOf(pos, bm)) {
    if (cap && to === bm.to)
      return pose({ tag: 'reprise', titre: t('Wrong recapture', 'Mauvaise reprise', 'Mala recaptura'), mal: [to], texte: t(`${v.v('You recapture', 'Your opponent recaptures')} with ${v.mien(role)}, but should have recaptured with ${bRole === role ? `the other ${nom(role)}` : v.mien(bRole)}.`, `${v.v('Tu reprends', 'Ton adversaire reprend')} avec ${v.mien(role)}, ${v.v('il fallait', 'il devait')} reprendre avec ${bRole === role ? `l’autre ${nom(role)}` : v.mien(bRole)}.`, `${v.v('Recapturas', 'Tu rival recaptura')} con ${v.mien(role)}, pero había que recapturar con ${bRole === role ? `${accord(role, 'el otro', 'la otra')} ${nom(role)}` : v.mien(bRole)}.`) });
    const x = `${v.mien(c.prev.capture)} ${sur(bm.to)}`;
    return pose({ tag: 'reprise', titre: t('Forgotten recapture', 'Reprise oubliée', 'Recaptura olvidada'), mal: [bm.to], texte: t(`${v.v('Your opponent had', 'You had')} just taken ${x}: ${v.v('you', 'they')} had to recapture right away.`, `${v.v('Ton adversaire venait', 'Tu venais')} de prendre ${x} : ${v.v('il fallait', 'il devait')} reprendre tout de suite.`, `${v.v('Tu rival acababa', 'Acababas')} de capturar ${x}: había que recapturar enseguida.`) });
  }
  if ((why.genre === 'abri' || why.genre === 'protege') && why.fort && why.cible) {
    const { role: r, sq: ou } = why.cible;
    const sq = ou === m.from ? to : ou;
    if (hanging(pos, us).some((h) => h.sq === ou) && hanging(next, us).some((h) => h.sq === sq) && !(sq === to && cap)) {
      const x = v.mien(r);
      if (sq === to) return pose({ tag: 'menace', titre: t('Still in danger', 'Toujours en danger', 'Sigue en peligro'), mal: [sq], texte: t(`${v.v('You move', 'Your opponent moves')} ${x}, but it’s still under attack ${sur(to)}.`, `${v.v('Tu déplaces', 'Ton adversaire déplace')} ${x}, mais ${pron(r)} reste ${accord(r, 'attaqué', 'attaquée')} ${sur(to)}.`, `${v.v('Mueves', 'Tu rival mueve')} ${x}, pero sigue ${accord(r, 'atacado', 'atacada')} ${sur(to)}.`) });
      return pose({ tag: 'menace', titre: IGNOREE(), mal: [sq], texte: t(`${cap1(x)} ${sur(sq)} was under attack. ${v.v('You play', 'Your opponent plays')} elsewhere, and the problem is still there.`, `${cap1(x)} ${sur(sq)} était ${accord(r, 'attaqué', 'attaquée')}. ${v.v('Tu joues', 'Ton adversaire joue')} ailleurs, et le problème reste entier.`, `${cap1(x)} ${sur(sq)} estaba ${accord(r, 'atacado', 'atacada')}. ${v.v('Juegas', 'Tu rival juega')} en otra parte, y el problema sigue ahí.`) });
    }
  }
  if (why.genre === 'gain' && ideal.net >= 1 && (ideal.net - here.net >= 2 || (ideal.net - here.net >= 1 && cpLoss >= 80)) && !(ideal.promoted && here.promoted)) {
    const RATE: Partial<Record<Motif['kind'], string>> = {
      fourchette: t('Missed fork', 'Fourchette manquée', 'Ataque doble desaprovechado'), clouage: t('Missed pin', 'Clouage manqué', 'Clavada desaprovechada'), enfilade: t('Missed skewer', 'Enfilade manquée', 'Enfilada desaprovechada'),
      decouverte: t('Missed discovery', 'Découverte manquée', 'Descubierta desaprovechada'), piegee: t('Piece to trap', 'Pièce à enfermer', 'Pieza por encerrar'), promotion: PROMO(), defenseur: t('Defender to remove', 'Défenseur à supprimer', 'Defensor por eliminar'),
    };
    // une seule prise, sans rien rendre : on peut dire quand
    const net1 = ideal.won.length === 1 && !ideal.lost.length;
    const loin = (ideal.firstWin?.index ?? 0) / 2;
    const quand = !net1 ? '' : loin === 0 ? t(' right away', ' tout de suite', ' de inmediato') : loin === 1 ? t(', one move later', ', un coup plus loin', ', una jugada después') : t(`, ${num(loin)} moves later`, `, ${num(loin)} coups plus loin`, `, ${num(loin)} jugadas después`);
    const b = butin(ideal.won, ideal.lost);
    const gain = ideal.promoted ? t('made a queen', 'faire une dame', 'coronar dama') : `${t('won', 'gagner', 'ganar')} ${b}${quand}`;
    const occasion = t(`${v.v('you', 'they')} could have ${gain}`, `${v.v('tu pouvais', 'il pouvait')} ${gain}`, `${v.v('podías', 'podía')} ${gain}`);
    const reste = wb >= 85 && wa >= 60 ? ' ' + t(`${v.v('You’re', 'They’re')} still ahead, but the game could have been over.`, `${v.v('Tu restes', 'Il reste')} devant, mais la partie pouvait être pliée.`, `${v.v('Sigues', 'Sigue')} por delante, pero la partida podía estar sentenciada.`) : '';
    if (venait) note.bref = `${cap1(occasion)}.${reste}`;
    return pose({
      tag: 'occasion', titre: (why.motif && RATE[why.motif.kind]) ?? (ideal.promoted ? PROMO() : ideal.net >= 3 ? t('Gift left on the table', 'Cadeau laissé sur la table', 'Regalo sin recoger') : t('Missed gain', 'Gain manqué', 'Ganancia perdida')),
      texte: `${venait ? `${venait}${t(':', ' :', ':')} ${occasion}` : t(`${v.v('You', 'Your opponent')} could have ${gain}`, `${v.v('Tu pouvais', 'Ton adversaire pouvait')} ${gain}`, `${v.v('Podías', 'Tu rival podía')} ${gain}`)}.${reste}`,
    });
  }

  // 5. rien ne tombe : erreur de plan
  const constat = plan(c, { pos, next, m, to, role, cap, best, rep, why, v });
  if (constat) return pose(constat);
  if (venait) return pose({ tag: 'occasion', titre: t('Unpunished mistake', 'Faute non punie', 'Error sin castigo'), texte: `${venait}${t(`, and ${v.v('you let', 'they let')} it go.`, `, et ${v.v('tu la laisses', 'il la laisse')} passer.`, `, y ${v.v('lo dejas', 'lo deja')} pasar.`)} ${passage(wb, wa, v.tu)}` });
  // à défaut, ce que la réponse adverse apporte
  let suite = '';
  if (reply) {
    const b = purpose({ ...c, fen: fenOf(next), uci: reply, before: c.after, ply: c.ply + 1, prev: { uci: c.uci, capture: cap?.role } }, reply, rep.pv, rep, 'il');
    const w = b.genre === 'roque' ? t(`gets ${v.v('their', 'your')} king to safety`, `met ${v.v('son', 'ton')} roi à l’abri`, `pone a salvo ${v.v('su', 'tu')} rey`) : court(b.texte);
    const x = chip(next, reply), deux = new RegExp(` (${t('and', 'et', 'y|e')}) `).test(w);
    suite = v.tu
      ? t(`Your opponent replies ${x}${w && `${deux ? ',' : ' and'} ${w}`}. `, `Ton adversaire répond ${x}${w && `${deux ? ',' : ' et'} ${w}`}. `, `Tu rival responde ${x}${w && (deux ? `, ${w}` : ` ${et(w)}`)}. `)
      : t(`The right reply: ${x}${w && `, which ${w}`}. `, `La bonne réponse : ${x}${w && `, qui ${w}`}. `, `La buena respuesta: ${x}${w && `, que ${w}`}. `);
  }
  const fin = isEndgame(pos);
  const fort = wb - wa > 10;
  return pose({ tag: fin ? 'finale' : 'initiative', titre: fin ? (fort ? t('Endgame going wrong', 'Finale mal engagée', 'Final mal encaminado') : t('Time lost in the endgame', 'Temps perdu en finale', 'Tiempo perdido en el final')) : fort ? t('Wrong plan', 'Mauvais plan', 'Mal plan') : t('Initiative given up', 'Initiative cédée', 'Iniciativa cedida'), texte: suite + passage(wb, wa, v.tu) });
}

/** Commentaire court pour un bon coup. */
export function explainGood(c: Ctx, verdict: string, only: boolean): Note {
  const pos = posOf(c.fen);
  const v = new Voix(c.me, pos.turn);
  const best = c.before[0];
  const isBest = best?.pv[0] === c.uci;
  const pv = isBest ? best.pv : [c.uci, ...(c.after[0]?.pv ?? [])];
  const ligne = isBest ? best : undefined;
  const why = purpose(c, c.uci, pv, ligne, v.tu ? 'tu' : 'il');
  const note: Note = { titre: '', texte: '', cases: [], fleches: [] };
  // en espagnol, « tú » se tait : le verbe suffit
  const dit = why.texte ? `${v.tu ? t(`You ${why.texte}`, `Tu ${why.texte}`, cap1(why.texte)) : `${t('Your opponent', 'Ton adversaire', 'Tu rival')} ${why.texte}`}.` : '';
  const BON = t('Good move', 'Bon coup', 'Buena jugada');
  const TITRES: Record<string, string> = {
    brillant: t('Winning sacrifice', 'Sacrifice gagnant', 'Sacrificio ganador'), tresbon: t('The only good move', 'Le seul bon coup', 'La única buena jugada'), meilleur: t('The best move', 'Le meilleur coup', 'La mejor jugada'),
    excellent: t('Excellent', 'Excellent', 'Excelente'), bon: BON, theorie: t('Book move', 'Coup de théorie', 'Jugada de teoría'), force: t('Forced move', 'Coup forcé', 'Jugada forzada'),
  };
  note.titre = TITRES[verdict] ?? BON;
  if (verdict === 'brillant') note.texte = `${t(`${v.v('You give', 'Your opponent gives')} up material and the position holds.`, `${v.v('Tu donnes', 'Ton adversaire donne')} du matériel et la position tient.`, `${v.v('Entregas', 'Tu rival entrega')} material y la posición aguanta.`)} ${dit}`.trim();
  else if (verdict === 'tresbon' || only) note.texte = `${dit} ${t('Every other move was clearly worse.', 'Tous les autres coups étaient nettement moins bons.', 'Todas las demás jugadas eran claramente peores.')}`.trim();
  else if (verdict === 'theorie') note.texte = dit || t('A known opening move.', 'Coup connu de l’ouverture.', 'Jugada conocida de la apertura.');
  else if (verdict === 'force') note.texte = t('There was only one legal move.', 'Il n’y avait qu’un seul coup légal.', 'Solo había una jugada legal.');
  else if (dit) note.texte = dit;
  else {
    const w = best ? winPct(best) : 50;
    if (verdict === 'meilleur') note.texte = t('It’s also Stockfish’s choice.', 'C’est aussi le choix de Stockfish.', 'También es la elección de Stockfish.');
    else if (w < 20) note.texte = t('The position is difficult, and this move doesn’t make it worse.', 'La position est difficile, et ce coup ne l’aggrave pas.', 'La posición es difícil, y esta jugada no la empeora.');
    else if (w > 80) note.texte = t('The advantage is preserved.', 'L’avantage est conservé.', 'La ventaja se mantiene.');
    else note.texte = t('Nothing to criticize: the position stays solid.', 'Rien à redire, la position reste solide.', 'Nada que objetar: la posición sigue siendo sólida.');
  }
  if (!isBest && best && verdict === 'bon') {
    const b = best.pv[0];
    const w = purpose(c, b, best.pv, best, 'passe');
    // rien à ajouter quand les deux coups font la même chose
    if (w.texte && w.fort && purpose(c, b, best.pv, best, 'il').texte !== purpose(c, c.uci, pv, ligne, 'il').texte) note.mieux = `${t('Even better:', 'Encore mieux :', 'Aún mejor:')} ${chip(pos, b)} ${w.texte}.`;
  }
  if (!isBest) note.correct = best?.pv.slice(0, 7);
  return note;
}

export { uciOf };
