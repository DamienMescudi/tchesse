//! Les parties de tournois (data/parties.db) : la matière première des puzzles créés par l'appli.
use rusqlite::{params, Connection, OpenFlags, OptionalExtension, Row};
use serde::Serialize;
use std::{path::PathBuf, sync::Mutex};

pub struct Parties {
    path: PathBuf,
    conn: Mutex<Option<Connection>>,
}

#[derive(Serialize)]
pub struct Partie {
    id: i64,
    blancs: String,
    noirs: String,
    eb: Option<i64>,
    en: Option<i64>,
    tb: Option<String>,
    tn: Option<String>,
    resultat: String,
    date: Option<String>,
    tournoi: String,
    url: Option<String>,
    coups: Vec<String>,
}

#[derive(Serialize)]
pub struct Moment {
    /// 1 : mat en un, 4 : mat en deux, 5 : mat plus long, 2 : gain, 3 : finale, 12 et 13 : les mêmes quand la punition n'a pas été vue
    genre: i64,
    /// demi-coup de la faute
    ply: i64,
    partie: Partie,
}

#[derive(Serialize)]
pub struct Infos {
    parties: i64,
    moments: i64,
}

const COLONNES: &str = "p.id,p.blancs,p.noirs,p.eb,p.en,p.tb,p.tn,p.resultat,p.date,t.nom,p.url,p.coups";

/// Deux octets par coup : départ, arrivée, promotion.
fn uci(c: u16) -> String {
    let case = |s: u16| [(b'a' + (s & 7) as u8) as char, (b'1' + (s >> 3 & 7) as u8) as char];
    let mut s: String = case(c & 63).into_iter().chain(case(c >> 6 & 63)).collect();
    if let Some(p) = ["", "n", "b", "r", "q"].get((c >> 12) as usize) {
        s.push_str(p);
    }
    s
}

fn lire(r: &Row, d: usize) -> rusqlite::Result<Partie> {
    let coups: Vec<u8> = r.get(d + 11)?;
    Ok(Partie {
        id: r.get(d)?,
        blancs: r.get(d + 1)?,
        noirs: r.get(d + 2)?,
        eb: r.get(d + 3)?,
        en: r.get(d + 4)?,
        tb: r.get(d + 5)?,
        tn: r.get(d + 6)?,
        resultat: r.get::<_, Option<String>>(d + 7)?.unwrap_or_else(|| "*".into()),
        date: r.get(d + 8)?,
        tournoi: r.get(d + 9)?,
        url: r.get(d + 10)?,
        coups: coups.chunks_exact(2).map(|c| uci(u16::from_le_bytes([c[0], c[1]]))).collect(),
    })
}

impl Parties {
    pub fn new(path: PathBuf) -> Self {
        Self { path, conn: Mutex::new(None) }
    }
    fn avec<T>(&self, f: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> Result<T, String> {
        let mut g = self.conn.lock().unwrap();
        if g.is_none() {
            let c = Connection::open_with_flags(&self.path, OpenFlags::SQLITE_OPEN_READ_ONLY)
                .map_err(|_| "parties.absentes".to_string())?;
            let _ = c.execute_batch("PRAGMA mmap_size=1000000000;");
            *g = Some(c);
        }
        f(g.as_ref().unwrap()).map_err(|e| e.to_string())
    }
}

#[tauri::command]
pub async fn parties_infos(db: tauri::State<'_, Parties>) -> Result<Infos, String> {
    db.avec(|c| {
        c.query_row("SELECT sum(CASE WHEN cle='parties' THEN valeur END), sum(CASE WHEN cle LIKE 'genre%' THEN valeur END) FROM infos", [], |r| {
            Ok(Infos { parties: r.get(0)?, moments: r.get(1)? })
        })
    })
}

/// Des moments tirés au hasard, dans les genres demandés.
#[tauri::command]
pub async fn parties_tirer(db: tauri::State<'_, Parties>, genres: Vec<i64>, nombre: usize) -> Result<Vec<Moment>, String> {
    db.avec(|c| {
        let mut tailles = vec![];
        for g in genres {
            let n: Option<i64> = c.query_row("SELECT valeur FROM infos WHERE cle=?", [format!("genre{g}")], |r| r.get(0)).optional()?;
            if let Some(n) = n.filter(|n| *n > 0) {
                tailles.push((g, n));
            }
        }
        if tailles.is_empty() {
            return Ok(vec![]);
        }
        let mut st = c.prepare_cached(&format!("SELECT m.ply,{COLONNES} FROM moments m JOIN parties p ON p.id=m.partie JOIN tournois t ON t.id=p.tournoi WHERE m.genre=? AND m.rang=?"))?;
        let mut out = vec![];
        for i in 0..nombre.min(400) {
            let (g, n) = tailles[i % tailles.len()];
            if let Some(m) = st.query_row(params![g, fastrand::i64(0..n)], |r| Ok(Moment { genre: g, ply: r.get(0)?, partie: lire(r, 1)? })).optional()? {
                out.push(m);
            }
        }
        Ok(out)
    })
}
