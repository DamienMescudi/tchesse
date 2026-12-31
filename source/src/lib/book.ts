import { langue, t } from './langue.svelte';
import data from './openings.json';
const named = data.n as unknown as Record<string, [string, string]>;
const inter = new Set(data.i as string[]);
const key = (fen: string) => fen.split(' ').slice(0, 2).join(' ');

export const inBook = (fen: string) => key(fen) in named || inter.has(key(fen));
export const openingOf = (fen: string) => named[key(fen)];

/** nom anglais, français, espagnol */
const TETES: [RegExp, string, string][] = [
  [/^Semi-Slav Defense/, 'Défense semi-slave', 'Defensa semieslava'],
  [/^Neo-Grünfeld Defense/, 'Défense néo-Grünfeld', 'Defensa neogrünfeld'],
  [/^Bogo-Indian Defense/, 'Défense bogo-indienne', 'Defensa bogoindia'],
  [/^Old Indian Defense/, 'Défense vieille-indienne', 'Defensa india antigua'],
  [/^Vienna Gambit, with Max Lange Defense/, 'Gambit viennois, défense Max Lange', 'Gambito vienés, defensa Max Lange'],
  [/^Vienna Gambit/, 'Gambit viennois', 'Gambito vienés'],
  [/Scandinavian Defense/, 'Défense scandinave', 'Defensa escandinava'],
  [/Sicilian Defense/, 'Défense sicilienne', 'Defensa siciliana'],
  [/French Defense/, 'Défense française', 'Defensa francesa'],
  [/Caro-Kann Defense/, 'Défense Caro-Kann', 'Defensa Caro-Kann'],
  [/Italian Game/, 'Partie italienne', 'Apertura italiana'],
  [/Ruy Lopez/, 'Partie espagnole', 'Apertura española'],
  [/Queen's Gambit Declined/, 'Gambit dame refusé', 'Gambito de dama rehusado'],
  [/Queen's Gambit Accepted/, 'Gambit dame accepté', 'Gambito de dama aceptado'],
  [/Queen's Gambit/, 'Gambit dame', 'Gambito de dama'],
  [/King's Gambit Accepted/, 'Gambit roi accepté', 'Gambito de rey aceptado'],
  [/King's Gambit Declined/, 'Gambit roi refusé', 'Gambito de rey rehusado'],
  [/King's Gambit/, 'Gambit roi', 'Gambito de rey'],
  [/Scotch Game/, 'Partie écossaise', 'Apertura escocesa'],
  [/Scotch Gambit/, 'Gambit écossais', 'Gambito escocés'],
  [/Vienna Game/, 'Partie viennoise', 'Apertura vienesa'],
  [/Four Knights Game/, 'Partie des quatre cavaliers', 'Apertura de los cuatro caballos'],
  [/Three Knights Opening/, 'Partie des trois cavaliers', 'Apertura de los tres caballos'],
  [/English Opening/, 'Ouverture anglaise', 'Apertura inglesa'],
  [/London System/, 'Système de Londres', 'Sistema Londres'],
  [/King's Indian Defense/, 'Défense est-indienne', 'Defensa india de rey'],
  [/King's Indian Attack/, 'Attaque est-indienne', 'Ataque indio de rey'],
  [/Queen's Indian Defense/, 'Défense ouest-indienne', 'Defensa india de dama'],
  [/Nimzo-Indian Defense/, 'Défense nimzo-indienne', 'Defensa nimzoindia'],
  [/Indian Defense/, 'Défense indienne', 'Defensa india'],
  [/Slav Defense/, 'Défense slave', 'Defensa eslava'],
  [/Dutch Defense/, 'Défense hollandaise', 'Defensa holandesa'],
  [/Pirc Defense/, 'Défense Pirc', 'Defensa Pirc'],
  [/Modern Defense/, 'Défense moderne', 'Defensa moderna'],
  [/Alekhine Defense/, 'Défense Alekhine', 'Defensa Alekhine'],
  [/Philidor Defense/, 'Défense Philidor', 'Defensa Philidor'],
  [/Petrov's Defense|Russian Game/, 'Défense russe', 'Defensa Petrov'],
  [/Nimzowitsch Defense/, 'Défense Nimzowitsch', 'Defensa Nimzowitsch'],
  [/Two Knights Defense/, 'Défense des deux cavaliers', 'Defensa de los dos caballos'],
  [/Bishop's Opening/, 'Début du fou', 'Apertura de alfil'],
  [/Center Game/, 'Partie du centre', 'Apertura del centro'],
  [/Queen's Pawn Game/, 'Partie du pion dame', 'Apertura de peón de dama'],
  [/King's Pawn Game/, 'Partie du pion roi', 'Apertura de peón de rey'],
  [/King's Knight Opening/, 'Début du cavalier roi', 'Apertura de caballo de rey'],
  [/Danish Gambit/, 'Gambit danois', 'Gambito danés'],
  [/Ponziani Opening/, 'Ouverture Ponziani', 'Apertura Ponziani'],
  [/Bird Opening/, 'Ouverture Bird', 'Apertura Bird'],
  [/Zukertort Opening/, 'Ouverture Zukertort', 'Apertura Zukertort'],
  [/Benoni Defense/, 'Défense Benoni', 'Defensa Benoni'],
  [/Grünfeld Defense/, 'Défense Grünfeld', 'Defensa Grünfeld'],
  [/Catalan Opening/, 'Ouverture catalane', 'Apertura catalana'],
  [/Trompowsky Attack/, 'Attaque Trompowsky', 'Ataque Trompowsky'],
  [/Owen Defense/, 'Défense Owen', 'Defensa Owen'],
  [/^Polish Opening/, 'Ouverture polonaise', 'Apertura polaca'],
  [/^Hungarian Opening/, 'Ouverture hongroise', 'Apertura húngara'],
  [/^Latvian Gambit/, 'Gambit letton', 'Gambito letón'],
  [/^English Defense/, 'Défense anglaise', 'Defensa inglesa'],
  [/^Polish Defense/, 'Défense polonaise', 'Defensa polaca'],
  [/^Portuguese Opening/, 'Ouverture portugaise', 'Apertura portuguesa'],
  [/^(.+) Countergambit/, 'Contre-gambit $1', 'Contragambito $1'],
  [/^(.+) Gambit Accepted/, 'Gambit $1 accepté', 'Gambito $1 aceptado'],
  [/^(.+) Gambit Declined/, 'Gambit $1 refusé', 'Gambito $1 rehusado'],
  [/^(.+) Gambit/, 'Gambit $1', 'Gambito $1'],
  [/^(.+) Defense/, 'Défense $1', 'Defensa $1'],
  [/^(.+) Opening/, 'Ouverture $1', 'Apertura $1'],
  [/^(.+) Attack/, 'Attaque $1', 'Ataque $1'],
  [/^(.+) System/, 'Système $1', 'Sistema $1'],
];
/** fin du nom anglais, français, espagnol, et le genre du mot espagnol */
const SUITES: [RegExp, string, string, 'f' | 'm'][] = [
  [/^(.+) Variation$/, 'variante $1', 'variante $1', 'f'], [/^(.+) Attack$/, 'attaque $1', 'ataque $1', 'm'], [/^(.+) Gambit$/, 'gambit $1', 'gambito $1', 'm'],
  [/^(.+) Defense$/, 'défense $1', 'defensa $1', 'f'], [/^(.+) System$/, 'système $1', 'sistema $1', 'm'], [/^(.+) Line$/, 'ligne $1', 'línea $1', 'f'],
  [/^(.+) Gambit Deferred$/, 'gambit $1 différé', 'gambito $1 diferido', 'm'], [/^(.+) Defense Deferred$/, 'défense $1 différée', 'defensa $1 diferida', 'f'], [/^(.+) Variation Accepted$/, 'variante $1 acceptée', 'variante $1 aceptada', 'f'],
  [/^(.+) Gambit Accepted$/, 'gambit $1 accepté', 'gambito $1 aceptado', 'm'], [/^(.+) Gambit Declined$/, 'gambit $1 refusé', 'gambito $1 rehusado', 'm'], [/^(.+) Countergambit$/, 'contre-gambit $1', 'contragambito $1', 'm'], [/^(.+) Counterattack$/, 'contre-attaque $1', 'contraataque $1', 'm'], [/^(.+) Opening$/, 'ouverture $1', 'apertura $1', 'f'],
];
/** au féminin, puis au masculin s'il change */
const MOTS_FR: Record<string, [string, string?]> = {
  Advance: ['d’avance'], Exchange: ['d’échange'], 'Delayed Exchange': ['d’échange différé'], Classical: ['classique'], 'Semi-Classical': ['semi-classique'], Closed: ['fermée', 'fermé'], Open: ['ouverte', 'ouvert'], Modern: ['moderne'], Main: ['principale', 'principal'], Normal: ['normale', 'normal'],
  Accepted: ['acceptée', 'accepté'], Declined: ['refusée', 'refusé'], London: ['de Londres'], Symmetrical: ['symétrique'], Orthodox: ['orthodoxe'], Traditional: ['traditionnelle', 'traditionnel'], Quiet: ['tranquille'], Central: ['centrale', 'central'], Old: ['ancienne', 'ancien'], Retreat: ['de la retraite'], Pin: ['du clouage'], Knight: ['du cavalier'],
  Fianchetto: ['du fianchetto'], Wing: ['de l’aile'], Dragon: ['du dragon'], 'Two Knights': ['des deux cavaliers'], 'Three Knights': ['des trois cavaliers'], 'Four Knights': ['des quatre cavaliers'], 'Two Pawns': ['des deux pions'], 'Four Pawns': ['des quatre pions'], "Bishop's": ['du fou'], "King's Pawn": ['du pion roi'], "King's Knight's": ['du cavalier roi'],
  "King's English": ['anglaise du roi', 'anglais du roi'], "King's Indian": ['est-indienne', 'est-indien'], Spanish: ['espagnole', 'espagnol'], Italian: ['italienne', 'italien'], Scotch: ['écossaise', 'écossais'], French: ['française', 'français'], Sicilian: ['sicilienne', 'sicilien'], Dutch: ['hollandaise', 'hollandais'], Russian: ['russe'], Czech: ['tchèque'],
  Polish: ['polonaise', 'polonais'], Portuguese: ['portugaise', 'portugais'], Austrian: ['autrichienne', 'autrichien'], Vienna: ['viennoise', 'viennois'], Berlin: ['berlinoise', 'berlinois'], Baltic: ['baltique'], Scandinavian: ['scandinave'], 'Anglo-Indian': ['anglo-indienne', 'anglo-indien'], 'Anglo-Slav': ['anglo-slave'], 'Anglo-Scandinavian': ['anglo-scandinave'],
  English: ['anglaise', 'anglais'], Hungarian: ['hongroise', 'hongrois'], Norwegian: ['norvégienne', 'norvégien'], Yugoslav: ['yougoslave'], Mexican: ['mexicaine', 'mexicain'], Indian: ['indienne', 'indien'], Slav: ['slave'],
  Moscow: ['de Moscou'], Leningrad: ['de Léningrad'], 'St. Petersburg': ['de Saint-Pétersbourg'],
};
/** au féminin, puis au masculin s'il change */
const MOTS_ES: Record<string, [string, string?]> = {
  Advance: ['del avance'], Exchange: ['del cambio'], 'Delayed Exchange': ['del cambio diferido'], Classical: ['clásica', 'clásico'], 'Semi-Classical': ['semiclásica', 'semiclásico'], Closed: ['cerrada', 'cerrado'], Open: ['abierta', 'abierto'], Modern: ['moderna', 'moderno'], Main: ['principal'], Normal: ['normal'],
  Accepted: ['aceptada', 'aceptado'], Declined: ['rehusada', 'rehusado'], London: ['Londres'], Symmetrical: ['simétrica', 'simétrico'], Orthodox: ['ortodoxa', 'ortodoxo'], Traditional: ['tradicional'], Quiet: ['tranquila', 'tranquilo'], Central: ['central'], Old: ['antigua', 'antiguo'], Retreat: ['de la retirada'], Pin: ['de la clavada'], Knight: ['de caballo'],
  Fianchetto: ['del fianchetto'], Wing: ['del flanco'], Dragon: ['del dragón'], 'Two Knights': ['de los dos caballos'], 'Three Knights': ['de los tres caballos'], 'Four Knights': ['de los cuatro caballos'], 'Two Pawns': ['de los dos peones'], 'Four Pawns': ['de los cuatro peones'], "Bishop's": ['de alfil'], "King's Pawn": ['de peón de rey'], "King's Knight's": ['de caballo de rey'],
  "King's English": ['inglesa de rey', 'inglés de rey'], "King's Indian": ['india de rey', 'indio de rey'], Spanish: ['española', 'español'], Italian: ['italiana', 'italiano'], Scotch: ['escocesa', 'escocés'], French: ['francesa', 'francés'], Sicilian: ['siciliana', 'siciliano'], Dutch: ['holandesa', 'holandés'], Russian: ['rusa', 'ruso'], Czech: ['checa', 'checo'],
  Polish: ['polaca', 'polaco'], Portuguese: ['portuguesa', 'portugués'], Austrian: ['austriaca', 'austriaco'], Vienna: ['vienesa', 'vienés'], Berlin: ['berlinesa', 'berlinés'], Baltic: ['báltica', 'báltico'], Scandinavian: ['escandinava', 'escandinavo'], 'Anglo-Indian': ['angloindia', 'angloindio'], 'Anglo-Slav': ['angloeslava', 'angloeslavo'], 'Anglo-Scandinavian': ['angloescandinava', 'angloescandinavo'],
  English: ['inglesa', 'inglés'], Hungarian: ['húngara', 'húngaro'], Norwegian: ['noruega', 'noruego'], Yugoslav: ['yugoslava', 'yugoslavo'], Mexican: ['mexicana', 'mexicano'], Indian: ['india', 'indio'], Slav: ['eslava', 'eslavo'],
  Moscow: ['de Moscú'], Leningrad: ['Leningrado'], 'St. Petersburg': ['de San Petersburgo'],
};
const ENTIERS: Record<string, [string, string]> = { 'Accelerated Dragon': ['dragon accéléré', 'dragón acelerado'], 'Mieses-Kotrč': ['variante Mieses-Kotroc', 'variante Mieses-Kotroc'], 'Modern Variations': ['variantes modernes', 'variantes modernas'], 'Old Benoni': ['ancienne Benoni', 'Benoni antigua'], 'Three Knights Game': ['partie des trois cavaliers', 'apertura de los tres caballos'], "Queen's Gambit Invitation": ['invitation au gambit dame', 'invitación al gambito de dama'], 'Paulsen Attack Variation': ['attaque Paulsen', 'ataque Paulsen'] };

/** ce qui se dit après le nom : « Accelerated Panov » devient « Panov accélérée » ; féminin, puis masculin */
const APRES: Record<string, { fr: [string, string]; es: [string, string] }> = {
  Accelerated: { fr: ['accélérée', 'accéléré'], es: ['acelerada', 'acelerado'] }, Reversed: { fr: ['inversée', 'inversé'], es: ['invertida', 'invertido'] }, Delayed: { fr: ['différée', 'différé'], es: ['diferida', 'diferido'] },
};
function qualifie(mot: string, masculin: boolean): string {
  const connu = t(MOTS_ES, MOTS_FR, MOTS_ES)[mot];
  if (connu) return (masculin && connu[1]) || connu[0];
  const [, avant, reste] = /^(Accelerated|Reversed|Delayed) (.+)$/.exec(mot) ?? [];
  if (avant) return `${qualifie(reste, masculin)} ${t(APRES[avant].es, APRES[avant].fr, APRES[avant].es)[+masculin]}`;
  return mot.replace(/'s$/, '');
}

/** Nom d'ouverture tel qu'il est rangé (en anglais), dans la langue du moment quand un usage existe. */
export function openingName(name: string): string {
  if (langue() === 'en') return name;
  const [head, tail] = name.split(/:\s*/, 2);
  const h = TETES.find(([re]) => re.test(head));
  const nom = h ? head.replace(h[0], t('', h[1], h[2])).replace(/'s$/, '') : head, first = nom.replace(', with ', t('', ', avec ', ', con '));
  if (!tail) return first;
  const suite = tail.split(',')[0].trim();
  const entier = ENTIERS[suite];
  if (entier) return `${first}, ${t('', ...entier)}`;
  for (const [re, fr, es, genre] of SUITES) {
    const m = suite.match(re);
    if (!m) continue;
    const masculin = t(false, /^(gambit|contre-gambit|système)/.test(fr), genre === 'm');
    return `${first}, ${t('', fr, es).replace('$1', qualifie(m[1], masculin))}`;
  }
  return `${first}, ${qualifie(suite, false)}`;
}


/** Le dernier nom d'ouverture rencontré dans la partie. */
export function ouvertureDe(fens: string[]): { nom: string; eco: string } | undefined {
  let o: { nom: string; eco: string } | undefined;
  for (const f of fens.slice(1, 40)) {
    if (!inBook(f)) break;
    const n = openingOf(f);
    if (n) o = { eco: n[0], nom: openingName(n[1]) };
  }
  return o;
}
