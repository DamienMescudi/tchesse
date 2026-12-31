// Ce qu'un coup calme change sur l'échiquier : chaque idée se constate sur la position, aucune n'est devinée.
import { between } from 'chessops/attacks';
import { SquareSet } from 'chessops/squareSet';
import { VALUE, alignments, attackersTo, attacksOf, makeSquare, opposite, squareFile, squareRank, withTurn, type Chess, type Color, type Role, type Square } from './chess';
import type { Verbe } from './explain';
import { t } from './langue.svelte';

export const colonne = (f: number) => SquareSet.fromFile(f);
/** rangée vue du camp `c` : 0 chez lui, 7 en face */
export const rangee = (s: Square, c: Color) => (c === 'white' ? squareRank(s) : 7 - squareRank(s));
export const centre = (s: Square) => Math.max(Math.abs(squareFile(s) - 3.5), Math.abs(squareRank(s) - 3.5));
/** cases qu'une pièce contrôle sans buter sur les siennes */
export const portee = (b: Chess['board'], s: Square) => attacksOf(b, s).diff(b[b.getColor(s)!]).size();

export function passe(b: Chess['board'], sq: Square, us: Color): boolean {
  const f = squareFile(sq);
  for (const p of b.pawn.intersect(b[opposite(us)])) if (Math.abs(squareFile(p) - f) <= 1 && rangee(p, us) > rangee(sq, us)) return false;
  return true;
}
/** pions doublés d'un camp */
export function doubles(b: Chess['board'], c: Color): number {
  let n = 0;
  for (let f = 0; f < 8; f++) n += Math.max(0, b.pawn.intersect(b[c]).intersect(colonne(f)).size() - 1);
  return n;
}
/** plus aucun pion de `c` ne pourra venir attaquer cette case */
export function trou(b: Chess['board'], s: Square, c: Color): boolean {
  for (const p of b.pawn.intersect(b[c])) if (Math.abs(squareFile(p) - squareFile(s)) === 1 && rangee(p, c) < rangee(s, c)) return false;
  return true;
}
/** matériel de `c` moins celui d'en face, sans les rois */
export function ecart(b: Chess['board'], c: Color): number {
  let n = 0;
  for (const s of b.occupied.diff(b.king)) n += (b.getColor(s) === c ? 1 : -1) * VALUE[b.getRole(s)!];
  return n;
}

export type Genre = 'mat' | 'gain' | 'reprise' | 'echange' | 'roque' | 'abri' | 'protege' | 'pare' | 'developpe' | 'cloue' | 'attaque' | 'centre' | 'roi' | 'passe' | 'tour' | 'echec' | 'prend' | 'activite' | 'pion' | 'empeche' | 'prepare' | '';
export interface Mots {
  mien: (r: Role) => string;
  autre: (r: Role) => string;
  /** un verbe, conjugué comme le reste de la phrase */
  V: Verbe;
  /** « tes » ou « ses » */
  tes: string;
  sur: (s: Square) => string;
}
export interface Idee {
  genre: Genre;
  dit: string;
  cible?: { role: Role; sq: Square };
}

/** Les idées d'un coup sans prise ni gain, de la plus parlante à la moins parlante. */
export function idees(pos: Chess, next: Chess, from: Square, to: Square, m: Mots): Idee[] {
  const us = pos.turn, foe = opposite(us), a = pos.board, b = next.board;
  const role = a.getRole(from)!;
  const out: Idee[] = [];
  const dit = (genre: Genre, texte: string, sq?: Square, r?: Role) => out.push({ genre, dit: texte, cible: sq === undefined ? undefined : { role: r ?? b.getRole(sq)!, sq } });
  const f = squareFile(to);
  const { mien, autre, V, tes, sur } = m;

  // une pièce clouée devant le roi retrouve sa liberté
  const roi = a.kingOf(us)!;
  const cloue = alignments(a, foe).find((x) => x.back === roi && VALUE[a.getRole(x.front)!] >= 3);
  if (cloue && cloue.front !== from && !alignments(b, foe).some((x) => x.front === cloue.front && x.back === b.kingOf(us))) dit('abri', `${V('free|frees|freed', 'libère|libérait|libères', 'libera|liberaba|liberas')} ${mien(a.getRole(cloue.front)!)} ${t('from the pin', 'du clouage', 'de la clavada')}`);

  if (role === 'pawn') {
    const vise = [...attacksOf(b, to).intersect(b.pawn).intersect(b[foe])].find((s) => centre(s) < 2.5);
    if (vise !== undefined) dit(centre(vise) < 1 ? 'centre' : 'pion', `${V('challenge|challenges|challenged', 'conteste|contestait|contestes', 'presiona|presionaba|presionas')} ${autre('pawn')} ${sur(vise)}`);
    for (const s of b.bishop.intersect(b[us])) if (rangee(s, us) === 0 && portee(a, s) <= 1 && portee(b, s) >= portee(a, s) + 2) dit('activite', `${V('open|opens|opened', 'libère|libérait|libères', 'abre|abría|abres')} ${t('a path for ', '', 'paso a ')}${mien('bishop')}`);
    const k = b.kingOf(us)!;
    if (rangee(k, us) === 0 && ![3, 4].includes(squareFile(k)) && Math.abs(squareFile(k) - squareFile(from)) <= 1 && b.rook.union(b.queen).intersect(b[foe]).nonEmpty()) {
      const devant = (x: Chess['board']) => [...attacksOf(x, k)].filter((s) => rangee(s, us) === 1 && !x[us].has(s)).length;
      if (!devant(a) && devant(b)) dit('roi', V('give|gives|given', 'donne|donnait|donnes', 'da|daba|das') + t(` ${mien('king')} some breathing room`, ` de l’air à ${mien('king')}`, ` aire a ${mien('king')}`));
    }
    const garde = [...attacksOf(b, to).intersect(b.pawn).intersect(b[us])].find((s) => attackersTo(b, s, foe).nonEmpty());
    if (garde !== undefined) dit('protege', `${V('support|supports|supported', 'soutient|soutenait|soutiens', 'apoya|apoyaba|apoyas')} ${mien('pawn')} ${sur(garde)}`, garde);
    // h3, a3… : une case où une pièce légère adverse allait venir
    if ([0, 7].includes(squareFile(from)) && !pos.isCheck()) {
      const p = withTurn(pos, foe), ctx = p.ctx();
      const case_ = [...attacksOf(b, to)].find((s) => rangee(s, us) === 3 && !b.occupied.has(s));
      const visiteur = case_ === undefined ? undefined : [...p.board[foe].intersect(p.board.knight.union(p.board.bishop))].find((s) => p.dests(s, ctx).has(case_));
      if (visiteur !== undefined) dit('empeche', V('keep|keeps|kept', 'empêche|empêchait|empêches', 'impide|impedía|impides') + t(` ${autre(p.board.getRole(visiteur)!)} out of ${makeSquare(case_!)}`, ` ${autre(p.board.getRole(visiteur)!)} de venir en ${makeSquare(case_!)}`, ` que ${autre(p.board.getRole(visiteur)!)} ${V('', '', 'llegue|llegara|llegue')} a ${makeSquare(case_!)}`), case_, p.board.getRole(visiteur));
    }
    if (rangee(to, us) >= 4) dit('pion', `${V('gain|gains|gained', 'gagne|gagnait|gagnes', 'gana|ganaba|ganas')} ${t('space', 'de la place', 'espacio')} ${f === 3 || f === 4 ? t('in the center', 'au centre', 'en el centro') : f < 3 ? t('on the queenside', 'à l’aile dame', 'en el flanco de dama') : t('on the kingside', 'à l’aile roi', 'en el flanco de rey')}`);
  }
  if (role === 'rook') {
    const miens = b.pawn.intersect(b[us]);
    const soutenu = [...miens.intersect(colonne(f))].find((s) => passe(b, s, us) && rangee(s, us) > rangee(to, us) && attacksOf(b, to).has(s));
    if (soutenu !== undefined) dit('passe', V('support|supports|supported', 'pousse|poussait|pousses', 'apoya|apoyaba|apoyas') + t(` ${tes} passed pawn on ${makeSquare(soutenu)} from behind`, ` derrière ${mien('pawn')} passé en ${makeSquare(soutenu)}`, ` desde atrás ${mien('pawn')} pasado en ${makeSquare(soutenu)}`));
    if (rangee(to, us) === 6 && rangee(from, us) !== 6) dit('tour', `${V('bring|brings|brought', 'installe|installait|installes', 'lleva|llevaba|llevas')} ${mien('rook')} ${t('to the seventh rank', 'sur la 7e rangée', 'a la séptima fila')}`);
    if (squareFile(from) !== f && miens.intersect(colonne(f)).isEmpty() && b.pawn.intersect(colonne(f)).nonEmpty()) dit('tour', `${V('put|puts|put', 'place|plaçait|places', 'coloca|colocaba|colocas')} ${mien('rook')} ${t(`on a file ${tes} pawns no longer block`, `sur une colonne que ${tes} pions ne bouchent plus`, `en una columna que ${tes} peones ya no tapan`)}`);
    const autreTour = [...b.rook.intersect(b[us])].find((s) => s !== to && squareFile(s) === f && between(s, to).intersect(b.occupied).isEmpty());
    if (autreTour !== undefined && squareFile(from) !== f) dit('tour', V('double|doubles|doubled', 'double|doublait|doubles', 'dobla|doblaba|doblas') + t(` rooks on the ${'abcdefgh'[f]}-file`, ` les tours sur la colonne ${'abcdefgh'[f]}`, ` las torres en la columna ${'abcdefgh'[f]}`));
  }
  const plus = portee(b, to) - portee(a, from);
  if (role === 'knight' && centre(to) < centre(from)) dit('activite', `${V('bring|brings|brought', 'rapproche|rapprochait|rapproches', 'acerca|acercaba|acercas')} ${mien('knight')} ${t('closer to the center', 'du centre', 'al centro')}`);
  if (role === 'bishop' && plus >= 3) dit('activite', `${V('put|puts|put', 'place|plaçait|places', 'coloca|colocaba|colocas')} ${mien('bishop')} ${t('on a more open diagonal', 'sur une diagonale plus ouverte', 'en una diagonal más abierta')}`);
  if ((role === 'queen' && plus >= 4) || (role === 'rook' && plus >= 4)) dit('activite', V('give|gives|given', 'donne|donnait|donnes', 'da|daba|das') + t(` ${mien(role)} more scope`, ` du champ à ${mien(role)}`, ` más juego a ${mien(role)}`));
  if (role === 'king' && !out.length && b.rook.union(b.queen).intersect(b[foe]).nonEmpty()) {
    const sienne = colonne(squareFile(from)).intersect(b.pawn).isEmpty() && colonne(f).intersect(b.pawn).nonEmpty();
    if (sienne) dit('roi', `${V('move|moves|moved', 'écarte|écartait|écartes', 'aparta|apartaba|apartas')} ${mien('king')} ${t('off the open file', 'de la colonne ouverte', 'de la columna abierta')}`);
  }
  // une pièce déjà attaquée reçoit un défenseur de plus
  if (role !== 'king') {
    const tenu = [...attacksOf(b, to).intersect(b[us]).diff(attacksOf(a, from))].filter((s) => s !== from && b.getRole(s) !== 'king' && attackersTo(b, s, foe).nonEmpty()).sort((x, y) => VALUE[b.getRole(y)!] - VALUE[b.getRole(x)!])[0];
    if (tenu !== undefined && !out.some((x) => x.genre === 'protege')) dit('protege', `${V('give|gives|given', 'renforce|renforçait|renforces', 'refuerza|reforzaba|refuerzas')} ${t('extra support to ', '', '')}${mien(b.getRole(tenu)!)} ${sur(tenu)}`, tenu);
  }
  const loin = (s: Square) => Math.max(Math.abs(squareFile(s) - squareFile(roi)), Math.abs(squareRank(s) - squareRank(roi)));
  if (role !== 'pawn' && role !== 'king' && rangee(to, us) < rangee(from, us) && loin(to) < loin(from) && !out.length) dit('activite', `${V('bring|brings|brought', 'ramène|ramenait|ramènes', 'trae|traía|traes')} ${mien(role)} ${t('back to defend', 'en défense', 'de vuelta a la defensa')}`);
  return out;
}

const PALIERS: [number, () => string][] = [
  [85, () => t('a winning position', 'une position gagnante', 'una posición ganadora')],
  [65, () => t('a clear advantage', 'un net avantage', 'una clara ventaja')],
  [55, () => t('a slight edge', 'un petit avantage', 'una ligera ventaja')],
  [45, () => t('an equal position', 'une position égale', 'una posición igualada')],
  [35, () => t('a slightly worse position', 'une position un peu moins bonne', 'una posición algo peor')],
  [15, () => t('a difficult position', 'une position difficile', 'una posición difícil')],
  [-1, () => t('a lost position', 'une position perdue', 'una posición perdida')],
];
/** L'état d'une partie en mots, du côté dont on donne les chances. */
export const etat = (w: number) => PALIERS.find(([x]) => w >= x)![1]();
/** Ce qui a changé entre deux moments, sans chiffres : ils sont déjà affichés à côté. */
export function passage(avant: number, apres: number, tu: boolean): string {
  const A = etat(avant), B = etat(apres);
  if (A === B)
    return avant >= 55
      ? t('The advantage shrinks a little.', 'L’avantage fond un peu.', 'La ventaja se reduce un poco.')
      : avant >= 45
        ? t('The balance tips a little.', 'La balance penche un peu.', 'La balanza se inclina un poco.')
        : t('The position gets even harder.', 'La position devient encore plus difficile.', 'La posición se complica aún más.');
  const debut = t(`${tu ? 'You' : 'They'} had ${A}`, `${tu ? 'Tu avais' : 'Il avait'} ${A}`, `${tu ? 'Tenías' : 'Tu rival tenía'} ${A}`);
  if (apres >= 55) return t(`${debut}, and only ${B} is left.`, `${debut}, il ne reste qu’${B}.`, `${debut} y ya solo queda ${B}.`);
  if (apres >= 45) return t(`${debut}, and now the game is level again.`, `${debut}, la partie redevient égale.`, `${debut} y la partida vuelve a estar igualada.`);
  return t(`${debut}, and now ${tu ? 'you' : 'they'} have ${B}.`, `${debut}, ${tu ? 'tu as' : 'il a'} maintenant ${B}.`, `${debut} y ahora ${tu ? 'tienes' : 'tiene'} ${B}.`);
}
