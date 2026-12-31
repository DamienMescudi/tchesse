//! Range les parties de tournois de Lichess dans une base SQLite, et repère au passage les
//! moments où un joueur a laissé filer la partie : ce sont les futurs puzzles.
//!
//! usage : cargo run --release -- <dossier de .pgn.zst> <parties.db>
//! source : https://database.lichess.org/#broadcasts (libre de droits, CC0)
use pgn_reader::{BufferedReader, RawComment, RawHeader, SanPlus, Skip, Visitor};
use rusqlite::{params, Connection};
use shakmaty::{Chess, Move, Position, Role};
use std::{
    collections::HashMap,
    fs,
    path::PathBuf,
    sync::{atomic::AtomicUsize, atomic::Ordering, mpsc, Mutex},
    time::Instant,
};

/// Avis de Stockfish après un coup, du point de vue des Blancs.
#[derive(Clone, Copy)]
enum Avis {
    Cp(i32),
    Mat(i32),
}
impl Avis {
    fn lire(s: &str) -> Option<Self> {
        match s.strip_prefix('#') {
            Some(m) => m.parse().ok().map(Avis::Mat),
            None => s.parse::<f32>().ok().map(|v| Avis::Cp((v * 100.0).round() as i32)),
        }
    }
    /// chances de gain (0-100) d'un camp, même formule que l'appli
    fn gain(self, blancs: bool) -> f64 {
        let s = if blancs { 1 } else { -1 };
        match self {
            Avis::Mat(n) => if n * s > 0 { 100.0 } else { 0.0 },
            Avis::Cp(c) => 100.0 / (1.0 + (-0.00368208 * f64::from((c * s).clamp(-1500, 1500))).exp()),
        }
    }
    fn mat_pour(self, blancs: bool) -> Option<i32> {
        match self {
            Avis::Mat(n) if (n > 0) == blancs => Some(n.abs()),
            _ => None,
        }
    }
}

pub struct Moment {
    /// demi-coup de la faute (0 = premier coup des Blancs)
    ply: i64,
    /// 1 : mat en un, 4 : mat en deux, 5 : mat en trois et plus, 2 : gain, 3 : gain en finale ;
    /// 12 et 13 : les mêmes, quand l'adversaire n'a pas vu la punition (donc plus difficile à voir)
    genre: i64,
}
pub struct Partie {
    tete: HashMap<&'static str, String>,
    coups: Vec<u8>,
    moments: Vec<Moment>,
    lus: usize,
}

#[derive(Default)]
struct Lecteur {
    pos: Chess,
    tete: HashMap<&'static str, String>,
    coups: Vec<u8>,
    avis: Vec<Option<Avis>>,
    lourdes: Vec<u8>,
    casse: bool,
}
const CLES: [&str; 13] = ["White", "Black", "WhiteElo", "BlackElo", "WhiteTitle", "BlackTitle", "Result", "Date", "UTCDate", "Event", "BroadcastName", "GameURL", "Variant"];

fn case(m: &Move) -> Option<u16> {
    let from = m.from()?;
    // le roque est écrit e1g1, comme Stockfish
    let to = match m {
        Move::Castle { king, rook } => shakmaty::Square::from_coords(if rook.file() > king.file() { shakmaty::File::G } else { shakmaty::File::C }, king.rank()),
        _ => m.to(),
    };
    let promo = match m.promotion() {
        None => 0,
        Some(Role::Knight) => 1,
        Some(Role::Bishop) => 2,
        Some(Role::Rook) => 3,
        _ => 4,
    };
    Some(from as u16 | (to as u16) << 6 | promo << 12)
}

impl Visitor for Lecteur {
    type Result = Option<Partie>;
    fn begin_game(&mut self) {
        *self = Self::default();
    }
    fn header(&mut self, k: &[u8], v: RawHeader<'_>) {
        if k == b"FEN" || k == b"SetUp" {
            self.casse = true; // départ inhabituel
        }
        if let Some(c) = CLES.iter().find(|c| c.as_bytes() == k) {
            let v = v.decode_utf8_lossy().trim().to_string();
            // variantes, et parties entre ordinateurs
            if *c == "Variant" && v != "Standard" || c.ends_with("Title") && v == "BOT" {
                self.casse = true;
            }
            if !v.is_empty() && v != "?" && !v.starts_with("????") {
                self.tete.insert(c, v);
            }
        }
    }
    fn end_headers(&mut self) -> Skip {
        Skip(self.casse || !self.tete.contains_key("White") || !self.tete.contains_key("Black"))
    }
    fn san(&mut self, s: SanPlus) {
        if self.casse {
            return;
        }
        let Some((m, c)) = s.san.to_move(&self.pos).ok().and_then(|m| case(&m).map(|c| (m, c))) else {
            self.casse = true;
            return;
        };
        self.coups.extend_from_slice(&c.to_le_bytes());
        self.pos.play_unchecked(&m);
        let b = self.pos.board();
        self.lourdes.push(((b.occupied() ^ b.pawns()) ^ b.kings()).count() as u8);
        self.avis.push(if self.pos.is_checkmate() { Some(Avis::Mat(if self.pos.turn().is_black() { 1 } else { -1 })) } else { None });
    }
    fn comment(&mut self, c: RawComment<'_>) {
        let t = String::from_utf8_lossy(c.as_bytes());
        if let (Some(i), Some(d)) = (t.find("[%eval "), self.avis.last_mut()) {
            let r = &t[i + 7..];
            *d = r.find([']', ',']).and_then(|f| Avis::lire(r[..f].trim()));
        }
    }
    fn begin_variation(&mut self) -> Skip {
        Skip(true)
    }
    fn end_game(&mut self) -> Self::Result {
        // un coup illisible dans une retransmission rend toute la suite douteuse
        if self.casse || self.coups.len() < 40 {
            return None;
        }
        let mut moments = vec![];
        let n = self.avis.len();
        for i in 8..n.saturating_sub(1) {
            let (Some(avant), Some(apres)) = (self.avis[i - 1], self.avis[i]) else { continue };
            let blancs = i % 2 == 1; // camp qui doit punir la faute
            let (g0, g1) = (avant.gain(blancs), apres.gain(blancs));
            let genre = match apres.mat_pour(blancs) {
                Some(m) if m <= 6 && g0 <= 80.0 => match m { 0 | 1 => 1, 2 => 4, _ => 5 },
                _ if g1 >= 76.0 && g0 <= 62.0 && g1 - g0 >= 22.0 => if self.lourdes[i] <= 6 { 3 } else { 2 },
                _ => continue,
            };
            let rate = self.avis[i + 1].is_some_and(|a| a.gain(blancs) < g1 - 20.0);
            moments.push(Moment { ply: i as i64, genre: if rate && (genre == 2 || genre == 3) { genre + 10 } else { genre } });
        }
        Some(Partie { tete: std::mem::take(&mut self.tete), coups: std::mem::take(&mut self.coups), moments, lus: self.avis.iter().flatten().count() })
    }
}

/// « 2026.09.01 », rien d'autre : certaines retransmissions ont des dates fantaisistes
fn date(d: Option<&str>) -> Option<&str> {
    d.filter(|d| d.len() == 10 && d.starts_with("20") && d.bytes().enumerate().all(|(i, c)| if i == 4 || i == 7 { c == b'.' } else { c.is_ascii_digit() }))
}

/// Tournois de jeunes : leurs parties restent dans la base, mais on ne fait pas un puzzle de la gaffe d'un enfant.
const JEUNES: &str = r"(?i)\b(u[- ]?\d{1,2}|(under|sub|ages?|o|g|b|open|girls|boys)[- ]?\d{1,2}|\d{1,2}[- ]?(and )?(under|ans)|youth|junior\w*|cadet\w*|kadet\w*|kids?|child\w*|school\w*|scholastic|student\w*|girls|boys|infantil\w*|juvenil\w*|escolar\w*|estudiant\w*|menores|alev[ií]n\w*|benjamin\w*|jeunes?|jugend\w*|sch[uü]ler\w*|mlad\w*|m[lł]odz\w*|giovan\w*|jovens|pioneer\w*)\b";
/// Niveau minimal des deux joueurs pour qu'une partie serve à créer des puzzles.
const NIVEAU: i64 = 1700;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut a = std::env::args().skip(1);
    let (dir, dst) = (PathBuf::from(a.next().expect("dossier des .pgn.zst")), PathBuf::from(a.next().expect("parties.db")));
    let mut files: Vec<_> = fs::read_dir(dir)?.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "zst")).collect();
    files.sort();
    files.reverse(); // les plus récentes d'abord
    let t0 = Instant::now();
    let tmp = dst.with_extension("db.tmp");
    let _ = fs::remove_file(&tmp);
    let mut db = Connection::open(&tmp)?;
    db.execute_batch(
        "PRAGMA page_size=8192; PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;
         CREATE TABLE tournois(id INTEGER PRIMARY KEY, nom TEXT);
         CREATE TABLE parties(id INTEGER PRIMARY KEY, blancs TEXT, noirs TEXT, eb INTEGER, en INTEGER, tb TEXT, tn TEXT, resultat TEXT, date TEXT, tournoi INTEGER, url TEXT, coups BLOB);
         CREATE TABLE moments(genre INTEGER, rang INTEGER, partie INTEGER, ply INTEGER, PRIMARY KEY(genre, rang)) WITHOUT ROWID;
         CREATE TABLE infos(cle TEXT PRIMARY KEY, valeur INTEGER) WITHOUT ROWID;",
    )?;
    let next = AtomicUsize::new(0);
    let refusees = AtomicUsize::new(0);
    let (tx, rx) = mpsc::sync_channel::<Vec<Partie>>(64);
    let tx = Mutex::new(Some(tx));
    let mut moments: HashMap<i64, Vec<(i64, i64)>> = HashMap::new();
    let (mut parties, mut analysees, mut coups) = (0i64, 0i64, 0i64);
    std::thread::scope(|s| -> Result<(), Box<dyn std::error::Error>> {
        for _ in 0..files.len().min(10) {
            let tx = tx.lock().unwrap().as_ref().unwrap().clone();
            let (next, files, refusees) = (&next, &files, &refusees);
            s.spawn(move || loop {
                let Some(f) = files.get(next.fetch_add(1, Ordering::SeqCst)) else { return };
                let mut r = BufferedReader::new(zstd::stream::read::Decoder::new(fs::File::open(f).unwrap()).unwrap());
                let mut v = Lecteur::default();
                let mut lot = Vec::with_capacity(500);
                loop {
                    match r.read_game(&mut v) {
                        Ok(Some(Some(p))) => lot.push(p),
                        Ok(Some(None)) => { refusees.fetch_add(1, Ordering::Relaxed); }
                        Ok(None) => break,
                        Err(e) => { eprintln!("{} : {e}", f.display()); break }
                    }
                    if lot.len() == 500 {
                        tx.send(std::mem::replace(&mut lot, Vec::with_capacity(500))).unwrap();
                    }
                }
                tx.send(lot).unwrap();
                eprintln!("{} lu, {} s", f.file_name().unwrap().to_string_lossy(), t0.elapsed().as_secs());
            });
        }
        tx.lock().unwrap().take();
        let w = db.transaction()?;
        {
            let jeunes = regex::Regex::new(JEUNES)?;
            let mut tournois: HashMap<String, i64> = HashMap::new();
            let mut st = w.prepare("INSERT INTO tournois VALUES(?,?)")?;
            let mut sp = w.prepare("INSERT INTO parties VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")?;
            for lot in rx {
                for p in lot {
                    parties += 1;
                    coups += p.coups.len() as i64 / 2;
                    analysees += (p.lus * 2 > p.coups.len() / 2) as i64;
                    let g = |k: &str| p.tete.get(k).map(String::as_str);
                    let nom = g("BroadcastName").or(g("Event")).unwrap_or("").to_string();
                    let n = tournois.len() as i64 + 1;
                    let t = *tournois.entry(nom.clone()).or_insert(n);
                    if t == n {
                        st.execute(params![t, nom])?;
                    }
                    let mineurs = jeunes.is_match(&nom) || g("Event").is_some_and(|e| jeunes.is_match(e));
                    let elo = |k| g(k).and_then(|v| v.parse::<i64>().ok()).filter(|v| (500..=3000).contains(v));
                    sp.execute(params![parties, g("White"), g("Black"), elo("WhiteElo"), elo("BlackElo"), g("WhiteTitle"), g("BlackTitle"), g("Result"), date(g("Date")).or(date(g("UTCDate"))), t, g("GameURL").map(|u| u.trim_start_matches("https://lichess.org/")), p.coups])?;
                    let source = !mineurs && elo("WhiteElo").min(elo("BlackElo")).is_some_and(|e| e >= NIVEAU);
                    for m in p.moments.into_iter().filter(|_| source) {
                        moments.entry(m.genre).or_default().push((parties, m.ply));
                    }
                }
            }
            let mut sm = w.prepare("INSERT INTO moments VALUES(?,?,?,?)")?;
            let mut si = w.prepare("INSERT INTO infos VALUES(?,?)")?;
            for (g, v) in &moments {
                for (k, (p, ply)) in v.iter().enumerate() {
                    sm.execute(params![g, k as i64, p, ply])?;
                }
                si.execute(params![format!("genre{g}"), v.len() as i64])?;
            }
            for (k, v) in [("parties", parties), ("analysees", analysees), ("coups", coups)] {
                si.execute(params![k, v])?;
            }
        }
        w.commit()?;
        Ok(())
    })?;
    drop(db);
    fs::rename(&tmp, &dst)?;
    println!("{parties} parties ({analysees} avec l'avis de Stockfish), {coups} coups, {} écartées", refusees.load(Ordering::Relaxed));
    for (g, v) in &moments {
        println!("genre {g} : {} moments", v.len());
    }
    println!("{} Mo, {} s", fs::metadata(&dst)?.len() / 1_000_000, t0.elapsed().as_secs());
    Ok(())
}
