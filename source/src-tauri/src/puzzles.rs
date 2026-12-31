//! Lecture de la base de puzzles, triée par niveau (identifiant croissant = niveau croissant).
use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, collections::HashSet, path::PathBuf, sync::Mutex};

pub struct Db {
    path: PathBuf,
    inner: Mutex<Option<Open>>,
}

struct Open {
    conn: Connection,
    ids: HashMap<String, i64>,
    keys: Vec<String>,
}

impl Db {
    pub fn new(path: PathBuf) -> Self {
        Self { path, inner: Mutex::new(None) }
    }
    fn with<T>(&self, f: impl FnOnce(&Open) -> rusqlite::Result<T>) -> Result<T, String> {
        let mut g = self.inner.lock().unwrap();
        if g.is_none() {
            let conn = Connection::open_with_flags(&self.path, OpenFlags::SQLITE_OPEN_READ_ONLY)
                .map_err(|_| "puzzles.absents".to_string())?;
            let _ = conn.execute_batch("PRAGMA mmap_size=2000000000; PRAGMA cache_size=-32000;");
            let mut ids = HashMap::new();
            let mut keys = Vec::new();
            {
                let mut st = conn.prepare("SELECT id,key FROM themes ORDER BY id").map_err(|e| e.to_string())?;
                let rows = st
                    .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))
                    .map_err(|e| e.to_string())?;
                for (id, key) in rows.flatten() {
                    ids.insert(key.clone(), id);
                    keys.push(key);
                }
            }
            *g = Some(Open { conn, ids, keys });
        }
        f(g.as_ref().unwrap()).map_err(|e| e.to_string())
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Query {
    min: i64,
    max: i64,
    #[serde(default)]
    any: Vec<String>,
    #[serde(default)]
    none: Vec<String>,
    count: usize,
    #[serde(default)]
    min_pop: i64,
    #[serde(default)]
    min_plays: i64,
    #[serde(default)]
    skip: Vec<String>,
}

#[derive(Serialize)]
pub struct Puzzle {
    id: String,
    fen: String,
    moves: Vec<String>,
    rating: i64,
    themes: Vec<String>,
    plays: i64,
}

fn masks(ids: &HashMap<String, i64>, keys: &[String]) -> (i64, i64) {
    let mut m = (0i64, 0i64);
    for k in keys {
        if let Some(&i) = ids.get(k) {
            if i < 62 {
                m.0 |= 1 << i
            } else {
                m.1 |= 1 << (i - 62)
            }
        }
    }
    m
}

#[tauri::command]
pub async fn puzzles(db: tauri::State<'_, Db>, query: Query) -> Result<Vec<Puzzle>, String> {
    db.with(|o| {
        let q = &query;
        let lo: Option<i64> = o
            .conn
            .query_row("SELECT first_id FROM bands WHERE rating>=? ORDER BY rating LIMIT 1", [q.min], |r| r.get(0))
            .optional()?;
        let hi: Option<i64> = o
            .conn
            .query_row("SELECT last_id FROM bands WHERE rating<=? ORDER BY rating DESC LIMIT 1", [q.max], |r| r.get(0))
            .optional()?;
        let (Some(lo), Some(hi)) = (lo, hi) else { return Ok(vec![]) };
        if hi < lo {
            return Ok(vec![]);
        }
        let any = masks(&o.ids, &q.any);
        let none = masks(&o.ids, &q.none);
        let free = q.any.is_empty() as i64;
        let mut st = o.conn.prepare_cached(
            "SELECT id,lid,fen,moves,rating,t0,t1,plays FROM puzzles
             WHERE id BETWEEN ?1 AND ?2 AND pop>=?3 AND plays>=?4
               AND (?5=1 OR (t0&?6)!=0 OR (t1&?7)!=0) AND (t0&?8)=0 AND (t1&?9)=0
             ORDER BY id LIMIT ?10",
        )?;
        let mut seen: HashSet<String> = q.skip.iter().cloned().collect();
        let mut out = Vec::new();
        let mut misses = 0;
        while out.len() < q.count.min(200) && misses < 12 {
            let start = fastrand::i64(lo..=hi);
            let before = out.len();
            for (a, b) in [(start, hi), (lo, start - 1)] {
                if b < a || out.len() > before {
                    continue;
                }
                let mut rows = st.query(params![a, b, q.min_pop, q.min_plays, free, any.0, any.1, none.0, none.1, 6])?;
                while let Some(r) = rows.next()? {
                    let lid: String = r.get(1)?;
                    if !seen.insert(lid.clone()) {
                        continue;
                    }
                    let (t0, t1): (i64, i64) = (r.get(5)?, r.get(6)?);
                    let themes = o
                        .keys
                        .iter()
                        .enumerate()
                        .filter(|(i, _)| if *i < 62 { t0 >> i & 1 == 1 } else { t1 >> (i - 62) & 1 == 1 })
                        .map(|(_, k)| k.clone())
                        .collect();
                    out.push(Puzzle {
                        id: lid,
                        fen: format!("{} 0 1", r.get::<_, String>(2)?),
                        moves: r.get::<_, String>(3)?.split(' ').map(str::to_string).collect(),
                        rating: r.get(4)?,
                        themes,
                        plays: r.get(7)?,
                    });
                    break;
                }
            }
            if out.len() == before {
                misses += 1;
            }
        }
        Ok(out)
    })
}

#[derive(Serialize)]
pub struct Stats {
    total: i64,
    themes: HashMap<String, i64>,
    /// niveau (par tranche de 100) -> nombre de puzzles
    buckets: Vec<(i64, i64)>,
    /// thème -> niveau -> nombre
    by_theme: HashMap<String, Vec<(i64, i64)>>,
}

#[tauri::command]
pub async fn puzzle_stats(db: tauri::State<'_, Db>) -> Result<Stats, String> {
    db.with(|o| {
        let mut s = Stats { total: 0, themes: HashMap::new(), buckets: vec![], by_theme: HashMap::new() };
        let mut st = o.conn.prepare("SELECT key,n FROM themes")?;
        for (k, n) in st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))?.flatten() {
            s.themes.insert(k, n);
        }
        let mut st = o.conn.prepare("SELECT bucket,theme,n FROM stats ORDER BY bucket")?;
        let rows = st.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?)))?;
        for (b, t, n) in rows.flatten() {
            if t < 0 {
                s.total += n;
                s.buckets.push((b, n));
            } else if let Some(k) = o.keys.get(t as usize) {
                s.by_theme.entry(k.clone()).or_default().push((b, n));
            }
        }
        Ok(s)
    })
}
